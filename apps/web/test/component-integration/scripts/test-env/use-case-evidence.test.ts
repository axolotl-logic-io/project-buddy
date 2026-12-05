import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  PRIMARY_USE_CASE_LANES,
  type UseCaseLane,
} from "../../../../scripts/test-env/primary-use-case-lanes.ts";
import { checkUseCaseEvidence } from "../../../../scripts/test-env/use-case-evidence.ts";
import { scratchDirectory } from "../../../support/scratch-directory.mts";
import { subprocesses } from "../../../support/subprocess-test-kit.mts";
import {
  parseWorkflow,
  stepOf,
  textAt,
} from "../../release-config-test-kit.ts";

// In this process, use_case_reply_order's test is quarantined. The
// verifier's process reads the real quarantine.
vi.mock(import("../../../../scripts/test-env/quarantine-scan.ts"), () => ({
  quarantinedUseCases: (): Set<string> => new Set(["use_case_reply_order"]),
}));

const WORKFLOWS = import.meta.glob<string>(
  "../../../../../../.github/workflows/ci.yml",
  { query: "?raw", import: "default", eager: true },
);
const WORKFLOW = parseWorkflow(
  WORKFLOWS["../../../../../../.github/workflows/ci.yml"] ?? "",
);

let root: string;

function laneDirectory(lane: UseCaseLane, shard?: number): string {
  let name = `use-case-evidence-${lane}`;
  if (shard !== undefined) {
    name = `${name}-${shard}`;
  }
  return join(root, "use-case-evidence", name);
}

function artifact(lane: UseCaseLane, shard?: number): string {
  return join(laneDirectory(lane, shard), "evidence.json");
}

async function verify(): Promise<{ status: number | null; stderr: string }> {
  const step = stepOf(WORKFLOW, "test", "name", "Verify use-case evidence");
  return await subprocesses().run("bash", ["-e", "-c", textAt(step, "run")], {
    allowFailure: true,
  });
}

function reportPassingLane(
  lane: UseCaseLane,
  cases: readonly string[] = PRIMARY_USE_CASE_LANES[lane],
  shard?: { current: number; total: number },
): void {
  const evidence = cases.map((slug) => ({
    titles: [slug, "test description"],
    at: "test/example",
    passed: true,
  }));
  vi.stubEnv("PB_USE_CASE_EVIDENCE_DIR", laneDirectory(lane, shard?.current));
  if (checkUseCaseEvidence(lane, evidence, shard)) {
    throw new Error(`Could not write test evidence for ${lane}`);
  }
}

describe("use case evidence", () => {
  beforeEach(() => {
    vi.stubEnv("PB_QUARANTINE", "run");
    root = scratchDirectory("buddy-use-case-evidence");
    vi.stubEnv("RUNNER_TEMP", root);
    reportPassingLane("repository");
    reportPassingLane("browser");
    reportPassingLane("server");
    const [first, ...rest] = PRIMARY_USE_CASE_LANES.system;
    reportPassingLane("system", [first], { current: 1, total: 2 });
    reportPassingLane("system", rest, { current: 2, total: 2 });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  test("verifies all four lanes when the two system shards together cover the system use cases", async () => {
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
    JSON.stringify({ lane: "repository", mode: "skippped", evidence: [] }),
    JSON.stringify({
      lane: "repository",
      mode: "run",
      evidence: [
        {
          titles: ["use_case_reply_order"],
          at: "test/example",
          passed: "true",
        },
      ],
    }),
  ])("rejects malformed evidence %s", async (input) => {
    writeFileSync(artifact("repository"), input);
    const { status, stderr } = await verify();

    expect(status).toBe(1);
    expect(stderr).toContain(
      "Cannot verify use-case evidence for test:repository",
    );
  });

  test("rejects evidence from a run that skipped quarantined tests", async () => {
    vi.stubEnv("PB_QUARANTINE", "skip");
    reportPassingLane("repository");
    const { status, stderr } = await verify();

    expect(status).toBe(1);
    expect(stderr).toContain("Quarantine mode was skip, expected run in CI");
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
        mode: "run",
        evidence: [
          {
            titles: ["use_case_reply_order"],
            at: "test/example",
            passed: false,
          },
        ],
      }),
    );
    const { status, stderr } = await verify();

    expect(status).toBe(1);
    expect(stderr).toContain(
      "use_case_reply_order: no passing test in test:repository",
    );
  });

  test("rejects system evidence when a shard is missing", async () => {
    rmSync(artifact("system", 1));
    const { status, stderr } = await verify();

    expect(status).toBe(1);
    expect(stderr).toContain("Missing or mismatched system shard evidence");
  });

  test("rejects system evidence for a test without a use-case title", async () => {
    writeFileSync(
      artifact("system", 1),
      JSON.stringify({
        lane: "system",
        mode: "run",
        shard: { current: 1, total: 2 },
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

  function captureOutput(log: string[], chunk: unknown): boolean {
    if (typeof chunk === "string") {
      log.push(chunk);
    } else if (chunk instanceof Uint8Array) {
      log.push(new TextDecoder().decode(chunk));
    } else {
      throw new TypeError("Expected process output as text or bytes");
    }
    return true;
  }

  describe("with use_case_reply_order's test quarantined", () => {
    const failing = [
      { titles: ["use_case_reply_order"], at: "test/example", passed: false },
    ];

    const logs: { stdout: string[]; stderr: string[] } = {
      stdout: [],
      stderr: [],
    };

    beforeEach(() => {
      vi.stubEnv("PB_USE_CASE_EVIDENCE_DIR", undefined);
      logs.stdout.length = 0;
      logs.stderr.length = 0;
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) =>
        captureOutput(logs.stdout, chunk),
      );
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) =>
        captureOutput(logs.stderr, chunk),
      );
    });

    test("a run that skips the quarantined tests doesn't need it to pass", () => {
      vi.stubEnv("PB_QUARANTINE", "skip");

      expect(checkUseCaseEvidence("repository", failing)).toBe(false);
      expect(logs.stdout).toContain(
        "use_case_reply_order: no passing test in test:repository, since its quarantined tests were skipped (PB_QUARANTINE=skip).\n",
      );
    });

    test("a nonpassing primary test without the tag prevents an excuse", () => {
      vi.stubEnv("PB_QUARANTINE", "skip");

      expect(
        checkUseCaseEvidence("repository", [
          ...failing,
          {
            titles: ["use_case_reply_order"],
            at: "test/other",
            passed: false,
            skippedAsQuarantined: false,
          },
        ]),
      ).toBe(true);
    });

    test("a run of every test, as on a release pull request, still needs it to pass", () => {
      vi.stubEnv("PB_QUARANTINE", "run");

      expect(checkUseCaseEvidence("repository", failing)).toBe(true);
      expect(logs.stderr).toContain(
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
});
