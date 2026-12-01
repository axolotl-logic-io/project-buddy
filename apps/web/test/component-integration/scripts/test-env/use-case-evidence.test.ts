import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  PRIMARY_USE_CASE_LANES,
  type UseCaseLane,
} from "../../../../scripts/test-env/primary-use-case-lanes.ts";
import { checkUseCaseEvidence } from "../../../../scripts/test-env/use-case-evidence.ts";

// In this process, use_case_reply_order's test is quarantined. The
// verifier's process reads the real quarantine.
vi.mock("../../../../scripts/test-env/quarantine-scan.ts", () => ({
  quarantinedUseCases: (): Set<string> => new Set(["use_case_reply_order"]),
}));

let root: string;

function laneDirectory(lane: UseCaseLane): string {
  return join(root, `use-case-evidence-${lane}`);
}

function artifact(lane: UseCaseLane): string {
  return join(laneDirectory(lane), "evidence.json");
}

function verify(): { status: number | null; stderr: string } {
  const result = spawnSync(
    process.execPath,
    ["scripts/test-env/verify-use-case-evidence.ts", root],
    { encoding: "utf8", timeout: 5000 },
  );
  if (result.error !== undefined) {
    throw result.error;
  }
  return result;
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
  vi.stubEnv("PB_QUARANTINE", "");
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

test("verifies passing evidence from all four lanes", () => {
  const { status, stderr } = verify();
  expect(status, stderr).toBe(0);
  expect(readFileSync(artifact("browser"), "utf8")).not.toContain(
    "test description",
  );
});

test("rejects missing evidence even when the other lanes pass", () => {
  rmSync(artifact("server"));
  const { status, stderr } = verify();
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
])("rejects malformed or empty evidence %s", (input) => {
  writeFileSync(artifact("repository"), input);
  const { status, stderr } = verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "Cannot verify use-case evidence for test:repository",
  );
});

test("rejects an artifact with evidence from a different lane", () => {
  writeFileSync(artifact("repository"), readFileSync(artifact("browser")));
  const { status, stderr } = verify();
  expect(status).toBe(1);
  expect(stderr).toContain("Expected repository evidence, received browser");
});

test("rejects evidence with no passing result for a lane's primary use case", () => {
  writeFileSync(
    artifact("repository"),
    JSON.stringify({
      lane: "repository",
      evidence: [
        { titles: ["use_case_reply_order"], at: "test/example", passed: false },
      ],
    }),
  );
  const { status, stderr } = verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "use_case_reply_order: no passing test in test:repository",
  );
});

test("rejects system evidence for a test without a use-case title", () => {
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
  const { status, stderr } = verify();
  expect(status).toBe(1);
  expect(stderr).toContain(
    "test/unlabelled: system test needs a use-case title or group",
  );
});

describe("with use_case_reply_order's test quarantined", () => {
  const failing = [
    { titles: ["use_case_reply_order"], at: "test/example", passed: false },
  ];

  beforeEach(() => {
    vi.stubEnv("PB_USE_CASE_EVIDENCE_DIR", undefined);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  test("a run that skips the quarantined tests doesn't need it to pass", () => {
    vi.stubEnv("PB_QUARANTINE", "skip");
    expect(checkUseCaseEvidence("repository", failing)).toBe(false);
    expect(process.stdout.write).toHaveBeenCalledWith(
      "use_case_reply_order: no passing test in test:repository, since its quarantined tests were skipped (PB_QUARANTINE=skip).\n",
    );
  });

  test("a run of every test, as on a release pull request, still needs it to pass", () => {
    vi.stubEnv("PB_QUARANTINE", "run");
    expect(checkUseCaseEvidence("repository", failing)).toBe(true);
    expect(process.stderr.write).toHaveBeenCalledWith(
      "Use-case check failed\nuse_case_reply_order: no passing test in test:repository\n",
    );
  });

  test("a run that skips the quarantined tests still needs the other use cases", () => {
    vi.stubEnv("PB_QUARANTINE", "skip");
    expect(checkUseCaseEvidence("browser", [])).toBe(true);
  });

  test("a run of only the quarantined tests checks no use case", () => {
    vi.stubEnv("PB_QUARANTINE", "only");
    expect(checkUseCaseEvidence("browser", [])).toBe(false);
  });
});
