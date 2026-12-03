// The two Compose database servers, compose.dev-db.yml's and
// compose.test-db.yml's: whether each is up, what holds its port when some
// other program does, and the PostgreSQL version its pinned image runs.
// `db:up` starts them, `mise run doctor` reports on them, and
// local-databases.ts refuses a server of another version.
//
// Node built-ins only: setup and doctor use it before npm ci.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inheritedEnvironment } from "../../../../scripts/node-environment.ts";

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const COMMAND_TIMEOUT_MS = 180_000;
// The log lines a server that won't start shows with its failure.
const LOG_LINES = 20;
const PROJECT_NAME = /^name: (?<value>\S+)$/mu;
const PUBLISHED_PORT = /"127\.0\.0\.1:(?<value>\d+):5432"/u;
const SERVER_VERSION = /^x-server-version: "(?<value>[^"]+)"$/mu;
const PROCESS_ID = /^p(?<pid>\d+)$/u;
const UP_COMMAND = "mise run //apps/web:db:up";
// A container in one of these states holds no port and serves nothing, so
// `db:up` recreates it: the test server's data is gone with it already, and
// the development server keeps its data in a volume.
const STOPPED_STATES = new Set(["created", "exited", "dead"]);

interface DatabaseServer {
  // What the server is for, as messages name it.
  readonly label: string;
  // The Compose file that defines it, in the site's folder.
  readonly composeFile: string;
  // Its Compose project, which labels its container.
  readonly project: string;
  // The port it publishes on 127.0.0.1.
  readonly port: number;
  // The PostgreSQL version of its pinned image, as server_version reports it.
  readonly version: string;
}

interface Container {
  readonly name: string;
  readonly state: string;
  readonly status: string;
}

// What a server's container and port are doing.
type ServerState =
  | { readonly kind: "up" }
  | { readonly kind: "absent" }
  | { readonly kind: "stopped"; readonly container: Container }
  | { readonly kind: "held"; readonly problem: string }
  | { readonly kind: "no-docker" };

type ContainerLookup =
  | { readonly docker: false }
  | { readonly docker: true; readonly container: Container | undefined };

interface Listener {
  readonly program: string;
  readonly pid: string;
}

interface Output {
  readonly ok: boolean;
  readonly stdout: string;
}

let servers: readonly DatabaseServer[] | undefined;

function composeValue(file: string, text: string, pattern: RegExp): string {
  const { value } = pattern.exec(text)?.groups ?? {};
  if (value === undefined) {
    throw new Error(`${file} doesn't match ${pattern.source}.`);
  }
  return value;
}

function composeServer(label: string, composeFile: string): DatabaseServer {
  const text = readFileSync(join(WEB_ROOT, composeFile), "utf8");
  return {
    label,
    composeFile,
    project: composeValue(composeFile, text, PROJECT_NAME),
    port: Number(composeValue(composeFile, text, PUBLISHED_PORT)),
    version: composeValue(composeFile, text, SERVER_VERSION),
  };
}

// The development server, then the test server, as their Compose files
// define them.
function databaseServers(): readonly DatabaseServer[] {
  servers ??= [
    composeServer("development database server", "compose.dev-db.yml"),
    composeServer("test database server", "compose.test-db.yml"),
  ];
  return servers;
}

function output(program: string, args: readonly string[]): Output {
  const result = spawnSync(program, args, {
    cwd: WEB_ROOT,
    env: inheritedEnvironment(),
    encoding: "utf8",
    timeout: COMMAND_TIMEOUT_MS,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    return { ok: false, stdout: "" };
  }
  return { ok: true, stdout: result.stdout };
}

function lines(text: string): string[] {
  return text.split("\n").filter((line) => line.trim() !== "");
}

// The server's own container, if it has one, and whether Docker answered.
function ownContainer(server: DatabaseServer): ContainerLookup {
  const { ok, stdout } = output("docker", [
    "ps",
    "--all",
    "--filter",
    `label=com.docker.compose.project=${server.project}`,
    "--format",
    "{{.Names}}|{{.State}}|{{.Status}}",
  ]);
  if (!ok) {
    return { docker: false };
  }
  const [line] = lines(stdout);
  if (line === undefined) {
    return { docker: true, container: undefined };
  }
  const [name = "", state = "", status = ""] = line.split("|");
  return { docker: true, container: { name, state, status } };
}

// The other containers that publish the server's port.
function otherContainers(server: DatabaseServer): string[] {
  const { stdout } = output("docker", [
    "ps",
    "--filter",
    `publish=${server.port.toString(10)}`,
    "--format",
    '{{.Names}}|{{.Label "com.docker.compose.project"}}',
  ]);
  return lines(stdout)
    .map((line) => line.split("|"))
    .filter(([, project]) => project !== server.project)
    .map(([name = ""]) => name);
}

// The processes listening on the server's port.
function listeners(server: DatabaseServer): Listener[] {
  const { stdout } = output("lsof", [
    "-nP",
    `-iTCP:${server.port.toString(10)}`,
    "-sTCP:LISTEN",
    "-Fp",
  ]);
  const pids = new Set(
    lines(stdout).flatMap((line) => {
      const { pid } = PROCESS_ID.exec(line)?.groups ?? {};
      if (pid === undefined) {
        return [];
      }
      return [pid];
    }),
  );
  return [...pids].map((pid) => {
    // The program alone: its arguments could hold a password.
    let program = output("ps", ["-o", "comm=", "-p", pid]).stdout.trim();
    if (program === "") {
      program = "a process";
    }
    return { program, pid };
  });
}

function portNeeded(server: DatabaseServer): string {
  return `Port ${server.port.toString(10)}, which the ${server.label} needs`;
}

const NO_STAND_IN =
  "Don't start a PostgreSQL server of your own in its place: the tests need the pinned image.";

// What holds the server's port when its own container doesn't, with how to
// free it.
function holderProblem(server: DatabaseServer): string | undefined {
  const [container] = otherContainers(server);
  if (container !== undefined) {
    return `${portNeeded(server)}, is held by the Docker container ${container}, not by the ${server.project} Compose project. Stop it with docker stop ${container} once nothing uses it, then run ${UP_COMMAND}.`;
  }
  const holders = listeners(server);
  if (holders.length > 0) {
    const named = holders.map(({ program, pid }) => `${program} (PID ${pid})`);
    const pids = holders.map(({ pid }) => pid);
    return `${portNeeded(server)}, is held by ${named.join(" and ")}, not by the ${server.project} Compose project. Stop it once nothing uses it, for example with kill ${pids.join(" ")}, then run ${UP_COMMAND}. ${NO_STAND_IN}`;
  }
  return undefined;
}

function serverState(server: DatabaseServer): ServerState {
  const lookup = ownContainer(server);
  let container: Container | undefined;
  if (lookup.docker) {
    ({ container } = lookup);
  }
  if (container !== undefined && !STOPPED_STATES.has(container.state)) {
    return { kind: "up" };
  }
  const problem = holderProblem(server);
  if (problem !== undefined) {
    return { kind: "held", problem };
  }
  if (!lookup.docker) {
    return { kind: "no-docker" };
  }
  if (container !== undefined) {
    return { kind: "stopped", container };
  }
  return { kind: "absent" };
}

function noDocker(server: DatabaseServer): string {
  return `The ${server.label} needs Docker, which isn't running. Start Docker, then run ${UP_COMMAND}. ${NO_STAND_IN}`;
}

// Why the server isn't serving on its port, with what to do; undefined
// when its own container is up. Changes nothing.
function serverProblem(server: DatabaseServer): string | undefined {
  const state = serverState(server);
  if (state.kind === "held") {
    return state.problem;
  }
  if (state.kind === "no-docker") {
    return noDocker(server);
  }
  if (state.kind === "stopped") {
    return `The ${server.label}'s container ${state.container.name} has stopped (${state.container.status}). Run ${UP_COMMAND} to recreate it.`;
  }
  if (state.kind === "absent") {
    return `The ${server.label} isn't running. Run ${UP_COMMAND} to start it.`;
  }
  return undefined;
}

function compose(
  server: DatabaseServer,
  args: readonly string[],
): readonly string[] {
  return ["compose", "--file", server.composeFile, ...args];
}

// Why the server didn't start: what holds its port now, or its container's
// state and last log lines.
function startFailure(server: DatabaseServer): string {
  const problem = holderProblem(server);
  if (problem !== undefined) {
    return problem;
  }
  const lookup = ownContainer(server);
  let state = "It has no container.";
  if (lookup.docker && lookup.container !== undefined) {
    state = `Its container ${lookup.container.name} is ${lookup.container.status}.`;
  }
  const logs = output(
    "docker",
    compose(server, ["logs", "--no-color", "--tail", String(LOG_LINES)]),
  ).stdout.trimEnd();
  let tail = "It printed no log lines.";
  if (logs !== "") {
    tail = `Its last log lines:\n${logs}`;
  }
  return `The ${server.label} didn't start. ${state} ${tail}`;
}

// Starts the server's own container and waits until it's healthy. A running
// container is left as it is, since every checkout shares it; a stopped one
// is recreated. Throws, saying why, when the port is held by something
// else, Docker isn't running, or the server won't start.
function startServer(server: DatabaseServer): void {
  const state = serverState(server);
  if (state.kind === "held") {
    throw new Error(state.problem);
  }
  if (state.kind === "no-docker") {
    throw new Error(noDocker(server));
  }
  const args = ["up", "--detach", "--wait"];
  if (state.kind === "stopped") {
    console.log(
      `The ${server.label}'s container ${state.container.name} had stopped (${state.container.status}); recreating it.`,
    );
    args.push("--force-recreate");
  }
  const result = spawnSync("docker", compose(server, args), {
    cwd: WEB_ROOT,
    env: inheritedEnvironment(),
    timeout: COMMAND_TIMEOUT_MS,
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.status !== 0) {
    throw new Error(startFailure(server));
  }
}

// Why a server at serverUrl that reports version isn't the pinned image's,
// or undefined if it is, or isn't one of the Compose servers.
function pinnedVersionProblem(
  serverUrl: string,
  version: string,
): string | undefined {
  const port = Number(new URL(serverUrl).port);
  const server = databaseServers().find((each) => each.port === port);
  if (server === undefined || server.version === version) {
    return undefined;
  }
  return `The server on 127.0.0.1:${port.toString(10)} runs PostgreSQL ${version}, but the ${server.label}'s image (${server.composeFile}) runs ${server.version}: some other server holds its port. Run mise run doctor to find it. ${NO_STAND_IN}`;
}

export type { DatabaseServer };
export { databaseServers, pinnedVersionProblem, serverProblem, startServer };
