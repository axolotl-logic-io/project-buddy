import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import process from "node:process";
import {
  inheritedEnvironment,
  processSetting,
} from "../../../../scripts/node-environment.ts";
import { subprocesses } from "../../../web/test/support/subprocess-test-kit.mts";
import { TEST_BUDGET } from "../../test-timeout.ts";

const subprocess = subprocesses(TEST_BUDGET);

interface RunOptions {
  fileName?: string;
  exitCode?: number;
  proxyInstalled?: boolean;
}

async function runCounter(
  source: string | Uint8Array,
  reply: string,
  options: RunOptions = {},
): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
  invocation: unknown;
}> {
  const directory = await mkdtemp(join(tmpdir(), "instruction-counter-"));
  try {
    return await runInDirectory(directory, source, reply, options);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function runInDirectory(
  directory: string,
  source: string | Uint8Array,
  reply: string,
  options: RunOptions,
): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
  invocation: unknown;
}> {
  const input = join(directory, options.fileName ?? "source.txt");
  const record = join(directory, "invocation.json");
  const agentDir = join(directory, "agent");
  if (options.proxyInstalled === true) {
    const proxyDir = join(agentDir, "npm/node_modules/pi-cliproxyapi");
    await mkdir(proxyDir, { recursive: true });
    await writeFile(join(proxyDir, "index.ts"), "");
  }
  const fixture = resolve(import.meta.dirname, "fake-pi.ts");
  await writeFile(input, source);
  await symlink(fixture, join(directory, "pi"));
  const originalPath = processSetting("path");
  const Path = directory + delimiter + (originalPath ?? "");
  const result = await subprocess.run(
    process.execPath,
    [resolve(import.meta.dirname, "../../src/cli.ts"), input],
    {
      allowFailure: true,
      env: {
        ...inheritedEnvironment(),
        PATH: Path,
        PI_CODING_AGENT_DIR: agentDir,
        counterTestReply: reply,
        counterTestRecord: record,
        counterTestExit: String(options.exitCode ?? 0),
      },
    },
  );
  let invocation: unknown;
  try {
    invocation = JSON.parse(await readFile(record, "utf8"));
  } catch {
    invocation = null;
  }
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    invocation,
  };
}

async function runInvalidInvocation(args: string[]): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
}> {
  const result = await subprocess.run(
    process.execPath,
    [resolve(import.meta.dirname, "../../src/cli.ts"), ...args],
    { allowFailure: true },
  );
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

export { runCounter, runInvalidInvocation };
