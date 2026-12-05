import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { z } from "zod";
import {
  PRIMARY_USE_CASE_LANES,
  SLUG_TITLE,
  type UseCaseLane,
} from "./primary-use-case-lanes.ts";
import {
  reportUseCaseProblems,
  type UseCaseEvidence,
} from "./use-case-evidence.ts";

const REQUIRED_QUARANTINE = { mode: "run", reason: "CI" } as const;
const LANES = Object.keys(PRIMARY_USE_CASE_LANES);
const ARTIFACT = z.strictObject({
  lane: z.custom<UseCaseLane>(
    (input) => typeof input === "string" && LANES.includes(input),
  ),
  mode: z.enum(["run", "skip", "only"]),
  shard: z
    .strictObject({
      current: z.int().positive(),
      total: z.int().positive(),
    })
    .exactOptional(),
  evidence: z.array(
    z.strictObject({
      titles: z.array(z.string().regex(SLUG_TITLE)),
      at: z.string().min(1),
      passed: z.boolean(),
      skippedAsQuarantined: z.boolean().exactOptional(),
    }),
  ),
});

function readArtifact(file: string, lane: string): z.infer<typeof ARTIFACT> {
  const input: unknown = JSON.parse(readFileSync(file, "utf8"));
  const artifact = ARTIFACT.parse(input);
  if (artifact.lane !== lane) {
    throw new Error(`Expected ${lane} evidence, received ${artifact.lane}`);
  }
  if (artifact.mode !== REQUIRED_QUARANTINE.mode) {
    throw new Error(
      `Quarantine mode was ${artifact.mode}, expected ${REQUIRED_QUARANTINE.mode} in CI`,
    );
  }
  return artifact;
}

function readSystemEvidence(directory: string): UseCaseEvidence[] {
  const files = globSync("use-case-evidence-system-*/evidence.json", {
    cwd: directory,
  });
  if (files.length === 0) {
    throw new Error("No system shard evidence was found");
  }
  return files.flatMap((file) => {
    const { shard, evidence } = readArtifact(join(directory, file), "system");
    if (
      shard === undefined ||
      shard.total !== files.length ||
      shard.current > shard.total ||
      file !==
        join(`use-case-evidence-system-${shard.current}`, "evidence.json")
    ) {
      throw new Error(`Missing or mismatched system shard evidence at ${file}`);
    }
    return evidence;
  });
}

function readLaneEvidence(directory: string, lane: string): UseCaseEvidence[] {
  if (lane === "system") {
    return readSystemEvidence(directory);
  }
  const file = join(directory, `use-case-evidence-${lane}`, "evidence.json");
  const { shard, evidence } = readArtifact(file, lane);
  if (shard !== undefined) {
    throw new Error(`Unexpected sharded evidence at ${file}`);
  }
  return evidence;
}

function verifyLane(directory: string, lane: string): boolean {
  try {
    const evidence = readLaneEvidence(directory, lane);
    return !reportUseCaseProblems(
      ARTIFACT.shape.lane.parse(lane),
      evidence,
      REQUIRED_QUARANTINE,
    );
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
