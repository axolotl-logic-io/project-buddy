import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  PRIMARY_USE_CASE_LANES,
  type UseCaseLane,
} from "../../../../scripts/test-env/primary-use-case-lanes.ts";
import { checkUseCaseEvidence } from "../../../../scripts/test-env/use-case-evidence.ts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import { REPOSITORY_TEST_TIMEOUT_MS } from "../../../support/test-timeouts.mts";

const subprocess = subprocesses(REPOSITORY_TEST_TIMEOUT_MS);

let root: string;

function laneDirectory(lane: UseCaseLane): string {
  return join(root, `use-case-evidence-${lane}`);
}

function artifact(lane: UseCaseLane): string {
  return join(laneDirectory(lane), "evidence.json");
}

async function verify(): Promise<{ status: number | null; stderr: string }> {
  return await subprocess.run(
    process.execPath,
    ["scripts/test-env/verify-use-case-evidence.ts", root],
    { allowFailure: true },
  );
}

function reportPassingLane(lane: UseCaseLane): void {
  const evidence = PRIMARY_USE_CASE_LANES[lane].map((slug) => ({
    titles: [slug, "test description"],
    at: "test/example",
    passed: true,
  }));
  vi.stubEnv("PB_USE_CASE_EVIDENCE_DIR", laneDirectory(lane));
  if (checkUseCaseEvidence(lane, evidence)) {
    throw new Error(`Could not write test evidence for ${lane}`);
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "buddy-use-case-evidence-"));
  reportPassingLane("repository");
  reportPassingLane("browser");
  reportPassingLane("server");
  reportPassingLane("system");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

test("verifies passing evidence from all four lanes", async () => {
  const { status, stderr } = await verify();
  expect(status, stderr).toBe(0);
  expect(readFileSync(artifact("browser"), "utf8")).not.toContain(
    "test description",
  );
});

test("rejects missing evidence even when the other lanes pass", async () => {
  rmSync(artifact("server"));
  const { status, stderr } = await verify();
  expect(status).toBe(1);
  expect(stderr).toContain("Cannot verify use-case evidence for test:server");
});

test.each([
  "{",
  JSON.stringify({ lane: "repository", evidence: [] }),
  JSON.stringify({
    lane: "repository",
    evidence: [
      { titles: ["use_case_reply_order"], at: "test/example", passed: "true" },
    ],
  }),
])("rejects malformed or empty evidence %s", async (input) => {
  writeFileSync(artifact("repository"), input);
  const { status, stderr } = await verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "Cannot verify use-case evidence for test:repository",
  );
});

test("rejects an artifact with evidence from a different lane", async () => {
  writeFileSync(artifact("repository"), readFileSync(artifact("browser")));
  const { status, stderr } = await verify();
  expect(status).toBe(1);
  expect(stderr).toContain("Expected repository evidence, received browser");
});

test("rejects evidence with no passing result for a lane's primary use case", async () => {
  writeFileSync(
    artifact("repository"),
    JSON.stringify({
      lane: "repository",
      evidence: [
        { titles: ["use_case_reply_order"], at: "test/example", passed: false },
      ],
    }),
  );
  const { status, stderr } = await verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "use_case_reply_order: no passing test in test:repository",
  );
});

test("rejects system evidence for a test without a use-case title", async () => {
  writeFileSync(
    artifact("system"),
    JSON.stringify({
      lane: "system",
      evidence: [
        ...PRIMARY_USE_CASE_LANES.system.map((slug) => ({
          titles: [slug],
          at: "test/example",
          passed: true,
        })),
        { titles: [], at: "test/unlabelled", passed: true },
      ],
    }),
  );
  const { status, stderr } = await verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "test/unlabelled: system test needs a use-case title or group",
  );
});
