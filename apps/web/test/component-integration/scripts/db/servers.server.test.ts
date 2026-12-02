// The database server checks and `db:up`'s start, against real Docker and
// real listeners, on a spare port with a throwaway Compose project of their
// own, so the shared development and test servers are never touched.
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { join, resolve } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it as test } from "vitest";
import {
  type DatabaseServer,
  serverProblem,
  startServer,
} from "../../../../scripts/db/servers.ts";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import { SERVER_TEST_BUDGET } from "../../../support/test-timeouts.mts";

const subprocess = subprocesses(SERVER_TEST_BUDGET);

const PINNED_IMAGE = /^\s+image: (?<image>\S+)$/mu;
const PROJECT_KEY_BYTES = 4;
let folder: string;
let server: DatabaseServer;
let projects: string[];
let listener: Server | undefined;

function pinnedImage(): string {
  const text = readFileSync(resolve("compose.test-db.yml"), "utf8");
  const { image } = PINNED_IMAGE.exec(text)?.groups ?? {};
  if (image === undefined) {
    throw new Error("compose.test-db.yml names no image.");
  }
  return image;
}

async function sparePort(): Promise<number> {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  await once(probe, "close");
  if (address === null || typeof address === "string") {
    throw new Error("The probe has no port.");
  }
  return address.port;
}

async function docker(...args: string[]): Promise<string> {
  return (await subprocess.run("docker", args)).stdout;
}

// A throwaway Compose project's server, whose one service runs command on
// the pinned image and publishes port, for the test to clean up.
function throwawayServer(
  command: readonly string[],
  port: number,
): DatabaseServer {
  const project = `pb-servers-test-${randomBytes(PROJECT_KEY_BYTES).toString("hex")}`;
  projects.push(project);
  const composeFile = join(folder, `${project}.yml`);
  writeFileSync(
    composeFile,
    JSON.stringify({
      name: project,
      services: {
        postgres: {
          image: pinnedImage(),
          command,
          ports: [`127.0.0.1:${port}:5432`],
          healthcheck: {
            test: ["CMD", "true"],
            interval: "1s",
            timeout: "3s",
            retries: 30,
          },
        },
      },
    }),
  );
  return {
    label: "throwaway database server",
    composeFile,
    project,
    port,
    version: "0",
  };
}

async function containerStates(project: string): Promise<string> {
  return (
    await docker(
      "ps",
      "--all",
      "--filter",
      `label=com.docker.compose.project=${project}`,
      "--format",
      "{{.State}}",
    )
  ).trim();
}

async function containerIds(project: string): Promise<string> {
  return (
    await docker(
      "ps",
      "--quiet",
      "--filter",
      `label=com.docker.compose.project=${project}`,
    )
  ).trim();
}

const START_FAILURE =
  /^(?=[\s\S]*didn't start)(?=[\s\S]*Exited \(1\))(?=[\s\S]*FATAL: the data folder is locked)/u;

describe("servers", () => {
  beforeEach(async () => {
    folder = scratchDirectory("buddy-servers");
    projects = [];
    const port = await sparePort();
    server = throwawayServer(["sleep", "infinity"], port);
  });

  afterEach(async () => {
    await Promise.all(
      projects.map((project) =>
        docker(
          "compose",
          "--project-name",
          project,
          "down",
          "--timeout",
          "0",
          "--remove-orphans",
        ),
      ),
    );
    if (listener !== undefined) {
      listener.close();
      await once(listener, "close");
      listener = undefined;
    }
    rmSync(folder, { recursive: true, force: true });
  });

  describe("a database server's port held by something else", () => {
    test("names the process and PID holding it and how to free it, and starts nothing", async () => {
      listener = createServer();
      listener.listen(server.port, "127.0.0.1");
      await once(listener, "listening");
      const problem = serverProblem(server);

      expect(problem).toContain(`Port ${server.port}`);
      expect(problem).toContain(`(PID ${process.pid})`);
      expect(problem).toContain(`kill ${process.pid}`);
      expect(() => startServer(server)).toThrow(`(PID ${process.pid})`);
      await expect(containerStates(server.project)).resolves.toBe("");
    });

    test("names another project's container holding it and how to stop it", async () => {
      const { composeFile, project } = throwawayServer(
        ["sleep", "infinity"],
        server.port,
      );
      await docker(
        "compose",
        "--file",
        composeFile,
        "up",
        "--detach",
        "--wait",
      );
      const problem = serverProblem(server);

      expect(problem).toContain(`Port ${server.port}`);
      expect(problem).toContain(`docker stop ${project}-postgres-1`);
      expect(() => startServer(server)).toThrow(
        `docker stop ${project}-postgres-1`,
      );
    });
  });

  describe("a database server whose container has stopped", () => {
    // Its first run leaves a marker in the container, so a stopped one can't
    // start again in place; only a new container starts.
    test("is reported, then recreated and started", async () => {
      const stale = throwawayServer(
        [
          "sh",
          "-c",
          "if [ -f /stale ]; then echo 'FATAL: stale state'; exit 1; fi; touch /stale; exec sleep infinity",
        ],
        server.port,
      );
      await docker(
        "compose",
        "--file",
        stale.composeFile,
        "up",
        "--detach",
        "--wait",
      );
      await docker(
        "compose",
        "--file",
        stale.composeFile,
        "stop",
        "--timeout",
        "0",
      );

      expect(serverProblem(stale)).toContain("has stopped (Exited");

      startServer(stale);

      await expect(containerStates(stale.project)).resolves.toBe("running");
      expect(serverProblem(stale)).toBeUndefined();
    });

    test("that won't start fails with its state and last log lines", () => {
      const broken = throwawayServer(
        ["sh", "-c", "echo 'FATAL: the data folder is locked'; exit 1"],
        server.port,
      );

      expect(() => startServer(broken)).toThrow(START_FAILURE);
    });
  });

  describe("a running database server", () => {
    test("is left running as it is", async () => {
      startServer(server);
      const started = await containerIds(server.project);
      startServer(server);

      expect(serverProblem(server)).toBeUndefined();
      await expect(containerIds(server.project)).resolves.toBe(started);
    });
  });
});
