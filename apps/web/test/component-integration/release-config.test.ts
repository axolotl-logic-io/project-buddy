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
const CANCELLED_CHECK = /failure\|cancelled|= cancelled/u;
// A Vercel CLI command that looks up the token's user, which answers "User
// not found" with the workflows' token, run as a command rather
// than named in a message.
const USER_LOOKUP_COMMAND =
  /(?:^\s*|npx\s+)vercel\s+(?:promote|inspect|rollback|whoami|ls)\b/mu;
const COMMENT_LINE = /^\s*#/u;
// The report's branch for a failed Go live step, up to the next branch.
const GO_LIVE_BRANCH =
  /elif stopped "\$PROMOTE"(?<branch>[\s\S]*?)\b(?:elif|else|fi)\b/u;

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
      "migrate",
      "promote",
      "verify",
      "smoke",
      "reopen",
    ]);
    expect(textAt(stepOf(release, "release", "id", "build"), "run")).toContain(
      "--prod --skip-domain",
    );
    expect(textAt(stepOf(release, "release", "id", "migrate"), "run")).toBe(
      "npx drizzle-kit migrate",
    );
    expect(textAt(stepOf(release, "release", "id", "migrate"), "if")).toBe(
      "steps.close.outputs.migrate == 'true'",
    );
    expect(textAt(stepOf(release, "release", "id", "smoke"), "run")).toContain(
      'scripts/release/smoke.ts "https://$PRODUCTION_HOST"',
    );
  });

  test("the integration workflow deploys only a preview of integration", () => {
    expect(triggers(integration)).toEqual(["push", "workflow_dispatch"]);
    expect(at(integration, "on", "push", "branches")).toEqual(["integration"]);
    expect(integrationWorkflow).not.toContain("--prod");
    expect(integrationWorkflow).not.toContain("vercel promote");
    expect(integrationWorkflow).not.toContain("drizzle-kit");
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
      "migrate",
      "promote",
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
    expect(textAt(report, "run")).toMatch(CANCELLED_CHECK);
  });

  // A release-failed issue whose `ops` label was removed still gets the
  // next failure's comment, not a duplicate issue.
  test("the open release-failed issue is found by title alone", () => {
    const report = textAt(
      stepOf(release, "release", "name", "Report the failure"),
      "run",
    );
    const listStart = report.indexOf("gh issue list");
    expect(listStart).toBeGreaterThan(-1);
    const list = report.slice(listStart, report.indexOf("--json", listStart));
    expect(list).not.toContain("--label");
    expect(list).toContain("in:title");
    expect(report).toContain("select(.title == $title)");
    const createStart = report.indexOf("gh issue create");
    expect(createStart).toBeGreaterThan(-1);
    const create = report.slice(
      createStart,
      report.indexOf("--body-file", createStart),
    );
    expect(create).toContain("--label ops");
  });
});

// Vercel's CLI answers "User not found" to `promote` with the workflows'
// token, so the release goes live through the REST API.
describe("going live", () => {
  test("no workflow runs a Vercel CLI command that looks up the user", () => {
    for (const workflow of [releaseWorkflow, integrationWorkflow]) {
      const code = workflow
        .split("\n")
        .filter((line) => !COMMENT_LINE.test(line))
        .join("\n");
      expect(code).not.toMatch(USER_LOOKUP_COMMAND);
    }
  });

  test("the release goes live through the REST API promote script", () => {
    const goLive = textAt(stepOf(release, "release", "id", "promote"), "run");
    expect(goLive).toContain(
      '.github/scripts/vercel-promote.sh" "$DEPLOYMENT_ID"',
    );
    expect(goLive).toContain(".github/scripts/vercel-deployment.sh");
  });

  // Keep the site closed if promotion fails and identify the target build.
  test("a Go live failure names the deployment to promote", () => {
    const report = stepOf(release, "release", "name", "Report the failure");
    const { branch = "" } =
      GO_LIVE_BRANCH.exec(textAt(report, "run"))?.groups ?? {};
    expect(branch).toContain("${DEPLOYMENT_ID");
    expect(branch).toContain("${DEPLOYMENT_URL");
    expect(branch).toContain("maintenance gate stays closed");
    expect(textAt(report, "env", "DEPLOYMENT_ID")).toContain(
      "steps.build.outputs.id",
    );
  });
});
