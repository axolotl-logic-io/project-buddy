import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HTTP_STATUS } from "@/http-status.ts";
import { releaseMaintenance, SMOKE_HEADER } from "@/release-maintenance.ts";
import { UPGRADE_COPY } from "@/ui/copy/upgrade.ts";

const DEPLOYMENT = "dpl_current";
const SITE = "https://example.test";
const BYPASS = "test-bypass";

function setReleaseState(state: unknown): void {
  vi.stubGlobal(
    "fetch",
    (): Promise<Response> => Promise.resolve(Response.json(state)),
  );
}

describe("production upgrades", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", DEPLOYMENT);
    vi.stubEnv(
      "RELEASE_CONFIG_URL",
      "https://edge-config.vercel.com/ecfg_test?token=example",
    );
    vi.stubEnv("VERCEL_AUTOMATION_BYPASS_SECRET", BYPASS);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  test("serves the upgrade page and refuses submissions while closed", async () => {
    setReleaseState(`closed:${DEPLOYMENT}`);
    const page = await releaseMaintenance(
      new Request(`${SITE}/quests`, { headers: { accept: "text/html" } }),
    );

    expect(page?.status).toBe(HTTP_STATUS.serviceUnavailable);
    expect(page?.headers.get("cache-control")).toBe("no-store");
    expect(page?.headers.get("content-type")).toContain("text/html");
    await expect(page?.text()).resolves.toContain(UPGRADE_COPY.title);

    const submission = await releaseMaintenance(
      new Request(`${SITE}/api/v1/quests`, { method: "POST" }),
    );

    expect(submission?.status).toBe(HTTP_STATUS.serviceUnavailable);
    expect(submission?.headers.get("content-type")).toContain("text/plain");
  });

  test("verification only allows the smoke test's signed-out GETs", async () => {
    setReleaseState(`verify:${DEPLOYMENT}`);
    const url = `${SITE}/login`;
    const headers = new Headers();
    headers.set(SMOKE_HEADER, BYPASS);

    await expect(
      releaseMaintenance(new Request(url, { headers })),
    ).resolves.toBeUndefined();
    expect((await releaseMaintenance(new Request(url)))?.status).toBe(
      HTTP_STATUS.serviceUnavailable,
    );

    const submission = new Request(url, { headers, method: "POST" });

    expect((await releaseMaintenance(submission))?.status).toBe(
      HTTP_STATUS.serviceUnavailable,
    );

    headers.set("cookie", "session=example");

    expect(
      (await releaseMaintenance(new Request(url, { headers })))?.status,
    ).toBe(HTTP_STATUS.serviceUnavailable);
  });

  test("only the open deployment serves traffic", async () => {
    const request = new Request(SITE);
    setReleaseState("open:dpl_previous");

    expect((await releaseMaintenance(request))?.status).toBe(
      HTTP_STATUS.serviceUnavailable,
    );

    setReleaseState(`open:${DEPLOYMENT}`);

    await expect(releaseMaintenance(request)).resolves.toBeUndefined();

    const probe = new Request(SITE, {
      headers: { "x-project-buddy-release-probe": "1" },
    });
    const gate = await releaseMaintenance(probe);

    expect(gate?.headers.get("x-project-buddy-release")).toBe(
      `${DEPLOYMENT} open:${DEPLOYMENT}`,
    );
  });

  test("a missing or unusable setting closes production only", async () => {
    vi.stubEnv("RELEASE_CONFIG_URL", undefined);
    const request = new Request(SITE);

    expect((await releaseMaintenance(request))?.status).toBe(
      HTTP_STATUS.serviceUnavailable,
    );

    vi.stubEnv("VERCEL_ENV", "preview");

    await expect(releaseMaintenance(request)).resolves.toBeUndefined();
  });
});
