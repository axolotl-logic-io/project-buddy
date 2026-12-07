// Guard production push releases, preview isolation and staged release safety.
import { describe, expect, test } from "vitest";
import packageJson from "../../package.json" with { type: "json" };
import vercelJson from "../../vercel.json" with { type: "json" };
import { requireTestCondition } from "../support/test-condition.ts";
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
    "../../../../.github/workflows/preview.yml",
  ],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);
const releaseWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/release.yml"] ?? "";
const previewWorkflow: string =
  WORKFLOWS["../../../../.github/workflows/preview.yml"] ?? "";

const release = parseWorkflow(releaseWorkflow);
const preview = parseWorkflow(previewWorkflow);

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
  test("blocks Git from deploying any branch to Vercel", () => {
    expect(vercelJson.git.deploymentEnabled).toBe(false);
  });

  test("only main pushes start production releases", () => {
    expect.hasAssertions();
    expect(triggers(release)).toStrictEqual(["push"]);
    expect(at(release, "on", "push", "branches")).toStrictEqual(["main"]);
    expect(textAt(release, "jobs", "release", "if")).toBe("");
    expect(textAt(release, "jobs", "release", "environment")).toBe(
      "production",
    );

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

    expect(stages).toStrictEqual([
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

  test("ready, same-repository pull requests into main deploy and smoke-test a preview", () => {
    expect(triggers(preview)).toStrictEqual(["pull_request"]);
    expect(at(preview, "on", "pull_request", "branches")).toStrictEqual([
      "main",
    ]);
    expect(at(preview, "on", "pull_request", "types")).toStrictEqual([
      "opened",
      "synchronize",
      "reopened",
      "edited",
      "ready_for_review",
    ]);
    expect(textAt(preview, "jobs", "preview", "environment")).toBe("preview");
    expect(textAt(preview, "jobs", "preview", "if")).toBe(
      [
        "github.event.pull_request.draft == false",
        "github.event.pull_request.head.repo.full_name == github.repository",
        "github.event.pull_request.user.login != 'dependabot[bot]'",
        "github.actor != 'dependabot[bot]'",
      ].join(" && "),
    );
    expect(textAt(preview, "concurrency", "cancel-in-progress")).toBe("true");

    const stages = stepsOf(preview, "preview")
      .map((step) => textAt(step, "id"))
      .filter((id) => id !== "");

    expect(stages).toStrictEqual(["build", "smoke"]);
  });

  test("only deployment jobs have repository read and issue write permissions", () => {
    const permissions = { contents: "read", issues: "write" };

    expect(textAt(release, "permissions")).toBe("{}");
    expect(textAt(preview, "permissions")).toBe("{}");
    expect(at(release, "jobs", "release", "permissions")).toStrictEqual(
      permissions,
    );
    expect(at(preview, "jobs", "preview", "permissions")).toStrictEqual(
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
  test.each([
    { workflow: release, job: "release" },
    { workflow: preview, job: "preview" },
  ])("every $job step finishes before the job limit", ({ workflow, job }) => {
    expect.hasAssertions();

    const deployment = at(workflow, "jobs", job);
    requireTestCondition(
      isMapping(deployment),
      `The workflow has no ${job} job`,
    );
    const jobLimit = minutes(deployment);

    expect(jobLimit).toBeGreaterThan(0);

    let sum = 0;
    for (const step of stepsOf(workflow, job)) {
      const name =
        ["name", "uses", "run"]
          .map((key) => textAt(step, key))
          .find((text) => text !== "") ?? "";
      const stepLimit = minutes(step);

      expect(stepLimit, `step ${name} has no timeout-minutes`).toBeGreaterThan(
        0,
      );
      expect(stepLimit).toBeLessThan(jobLimit);

      sum += stepLimit;
    }
    const mise = stepsOf(workflow, job).find((step) =>
      textAt(step, "uses").startsWith("jdx/mise-action@"),
    );

    expect(at(mise ?? {}, "env", "MISE_GITHUB_TOKEN")).toContain(
      "github.token",
    );
    expect(sum).toBeLessThan(jobLimit);
  });

  test("the failure report also runs when the release is cancelled", () => {
    const report = stepOf(release, "release", "name", "Report the failure");
    const condition = textAt(report, "if");

    expect(condition).toContain("failure()");
    expect(condition).toContain("cancelled()");
  });

  test("the preview reports failures", () => {
    const report = stepOf(preview, "preview", "name", "Report the failure");

    expect(textAt(report, "if")).toBe("failure()");
  });
});
