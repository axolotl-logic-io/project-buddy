// Guard production push releases, preview isolation and staged release safety.
import { describe, expect, test } from "vitest";
import packageJson from "../../package.json" with { type: "json" };
import vercelJson from "../../vercel.json" with { type: "json" };
import {
  at,
  isMapping,
  parseWorkflow,
  stepOf,
  stepsOf,
  textAt,
  type YamlMapping,
} from "./release-config-test-kit.ts";

const WORKFLOWS = import.meta.glob<string>(
  [
    "../../../../.github/workflows/release.yml",
    "../../../../.github/workflows/integration.yml",
  ],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);
const releaseWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/release.yml"] ?? "";
const integrationWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/integration.yml"] ?? "";

const release = parseWorkflow(releaseWorkflow);
const integration = parseWorkflow(integrationWorkflow);

const PUSH_COMMIT = /^\$\{\{ github\.sha \}\}$/u;
// The keys under the workflow's `on:`.
function triggers(workflow: YamlMapping): readonly string[] {
  const on = at(workflow, "on");
  if (!isMapping(on)) {
    return [];
  }
  return Object.keys(on);
}

// A step's or job's `timeout-minutes`, or NaN when it has none.
function minutes(mapping: YamlMapping): number {
  const text = textAt(mapping, "timeout-minutes");
  if (text === "") {
    return Number.NaN;
  }
  return Number(text);
}

describe("release configuration", () => {
  test("Vercel never deploys any branch from Git", () => {
    expect(vercelJson.git.deploymentEnabled).toBe(false);
  });

  test("only main pushes start production releases", () => {
    expect(triggers(release)).toEqual(["push"]);
    expect(at(release, "on", "push", "branches")).toEqual(["main"]);
    expect(textAt(release, "jobs", "release", "if")).toBe("");
    const checkouts = stepsOf(release, "release").filter((step) =>
      textAt(step, "uses").startsWith("actions/checkout@"),
    );
    expect(checkouts.length).toBeGreaterThan(0);
    for (const checkout of checkouts) {
      expect(textAt(checkout, "with", "ref")).toMatch(PUSH_COMMIT);
    }
  });

  test("releases finish serially and stage production changes safely", () => {
    expect(textAt(release, "concurrency", "group")).toBe("production-release");
    expect(textAt(release, "concurrency", "cancel-in-progress")).toBe("false");
    const stages = stepsOf(release, "release")
      .map((step) => textAt(step, "id"))
      .filter((id) => id !== "");
    expect(stages).toEqual([
      "build",
      "close",
      "promote",
      "migrate",
      "verify",
      "smoke",
      "reopen",
    ]);
    expect(textAt(stepOf(release, "release", "id", "migrate"), "if")).toBe("");
  });

  test("the integration workflow deploys only a preview of integration", () => {
    expect(triggers(integration)).toEqual(["push", "workflow_dispatch"]);
    expect(at(integration, "on", "push", "branches")).toEqual(["integration"]);
    expect(textAt(integration, "concurrency", "cancel-in-progress")).toBe(
      "true",
    );
    const stages = stepsOf(integration, "preview")
      .map((step) => textAt(step, "id"))
      .filter((id) => id !== "");
    expect(stages).toEqual(["build", "smoke"]);
  });

  test("only deployment jobs have repository read and issue write permissions", () => {
    const permissions = { contents: "read", issues: "write" };
    expect(textAt(release, "permissions")).toBe("{}");
    expect(textAt(integration, "permissions")).toBe("{}");
    expect(at(release, "jobs", "release", "permissions")).toEqual(permissions);
    expect(at(integration, "jobs", "preview", "permissions")).toEqual(
      permissions,
    );
  });

  // With no npm scripts and no build command, Vercel builds with plain
  // `next build`, which runs no migrations.
  test("the Vercel build is plain next build", () => {
    expect(packageJson).not.toHaveProperty("scripts");
    expect(vercelJson).not.toHaveProperty("buildCommand");
  });
});

// The failure report must run however a release stops.
describe("release failure reports", () => {
  // A step past its own limit fails while the job still runs, so the
  // failure report runs too.
  test("long release steps time out before the job does", () => {
    const releaseJob = at(release, "jobs", "release");
    if (!isMapping(releaseJob)) {
      throw new Error("The release workflow has no release job");
    }
    const job = minutes(releaseJob);
    expect(job).toBeGreaterThan(0);
    let sum = 0;
    for (const id of [
      "build",
      "close",
      "promote",
      "migrate",
      "verify",
      "smoke",
      "reopen",
    ]) {
      const step = minutes(stepOf(release, "release", "id", id));
      expect(step, `step ${id} has no timeout-minutes`).toBeGreaterThan(0);
      expect(step).toBeLessThan(job);
      sum += step;
    }
    expect(sum).toBeLessThan(job);
  });

  test("the failure report also runs when the release is cancelled", () => {
    const report = stepOf(release, "release", "name", "Report the failure");
    const condition = textAt(report, "if");
    expect(condition).toContain("failure()");
    expect(condition).toContain("cancelled()");
  });

  test("the preview can report failures before its job times out", () => {
    const previewJob = at(integration, "jobs", "preview");
    if (!isMapping(previewJob)) {
      throw new Error("The integration workflow has no preview job");
    }
    const job = minutes(previewJob);
    let sum = 0;
    const commands = stepsOf(integration, "preview").filter(
      (step) => textAt(step, "run") !== "",
    );
    for (const step of commands) {
      const limit = minutes(step);
      expect(limit).toBeGreaterThan(0);
      sum += limit;
    }
    expect(sum).toBeLessThan(job);
    const report = stepOf(integration, "preview", "name", "Report the failure");
    expect(textAt(report, "if")).toBe("failure()");
  });
});
