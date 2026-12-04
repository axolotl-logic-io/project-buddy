import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { z } from "zod";
import {
  PRIMARY_USE_CASE_LANES,
  SLUG_TITLE,
  type UseCaseLane,
} from "./primary-use-case-lanes.ts";
import { reportUseCaseProblems } from "./use-case-evidence.ts";

const REQUIRED_QUARANTINE = { mode: "run", reason: "CI" } as const;
const LANES = Object.keys(PRIMARY_USE_CASE_LANES);
const ARTIFACT = z.strictObject({
  lane: z.custom<UseCaseLane>(
    (input) => typeof input === "string" && LANES.includes(input),
  ),
  mode: z.enum(["run", "skip", "only"]),
  evidence: z.array(
    z.strictObject({
      titles: z.array(z.string().regex(SLUG_TITLE)),
      at: z.string().min(1),
      passed: z.boolean(),
      skippedAsQuarantined: z.boolean().exactOptional(),
    }),
  ),
});

function verifyLane(directory: string, lane: string): boolean {
  const file = join(directory, `use-case-evidence-${lane}`, "evidence.json");
  try {
    const input: unknown = JSON.parse(readFileSync(file, "utf8"));
    const { lane: reportedLane, mode, evidence } = ARTIFACT.parse(input);
    if (reportedLane !== lane) {
      throw new Error(`Expected ${lane} evidence, received ${reportedLane}`);
    }
    if (mode !== REQUIRED_QUARANTINE.mode) {
      throw new Error(
        `Quarantine mode was ${mode}, expected ${REQUIRED_QUARANTINE.mode} in CI`,
      );
    }
    return !reportUseCaseProblems(reportedLane, evidence, REQUIRED_QUARANTINE);
  } catch (error) {
    let message = "Unexpected evidence error";
    if (error instanceof Error) {
      ({ message } = error);
    }
    process.stderr.write(
      `Cannot verify use-case evidence for test:${lane}: ${message}\n`,
    );
    return false;
  }
}

function verifyArtifacts(directory: string): void {
  const verified = LANES.map((lane) => verifyLane(directory, lane));
  if (verified.includes(false)) {
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`Verified use-case evidence for ${LANES.join(", ")}\n`);
}

const [, , artifactDirectory]: string[] = process.argv;
if (artifactDirectory === undefined || artifactDirectory === "") {
  throw new Error(
    "Pass the directory containing the current run's use-case artifacts",
  );
}
verifyArtifacts(artifactDirectory);
