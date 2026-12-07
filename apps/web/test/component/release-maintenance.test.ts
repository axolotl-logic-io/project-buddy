import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HTTP_STATUS } from "@/http-status.ts";
import { SMOKE_HEADER } from "@/release-headers.ts";
import { releaseMaintenance } from "@/release-maintenance.ts";

const DEPLOYMENT = "dpl_current";
const SITE = "https://example.test";
const BYPASS = "test-bypass";

function setReleaseState(state: unknown): void {
  vi.stubGlobal(
    "fetch",
    (): Promise<Response> => Promise.resolve(Response.json(state)),
  );
}

describe("production release gate", () => {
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

  test.each(["closed", "verify"])("reads go through in %s", async (phase) => {
    setReleaseState(`${phase}:${DEPLOYMENT}`);

    await expect(
      releaseMaintenance(
        new Request(`${SITE}/quests`, { headers: { accept: "text/html" } }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      releaseMaintenance(new Request(`${SITE}/api/v1/quests`)),
    ).resolves.toBeUndefined();
  });

  test.each([
    { method: "POST", path: "/quests", headers: { "next-action": "action" } },
    { method: "POST", path: "/login" },
    { method: "PUT", path: "/api/appearance" },
    { method: "PATCH", path: "/api/appearance" },
    { method: "DELETE", path: "/api/appearance" },
    { method: "GET", path: "/api/zotero/callback" },
    { method: "HEAD", path: "/api/zotero/callback" },
  ])(
    "refuses $method $path before it can write",
    async ({ method, path, headers }) => {
      setReleaseState(`closed:${DEPLOYMENT}`);
      const submission = await releaseMaintenance(
        new Request(`${SITE}${path}`, { method, headers: headers ?? {} }),
      );

      expect(submission?.status).toBe(HTTP_STATUS.serviceUnavailable);
      expect(submission?.headers.get("cache-control")).toBe("no-store");
      expect(submission?.headers.get("content-type")).toBe("text/plain");
      await expect(submission?.text()).resolves.toBe("updating");
    },
  );

  test("the versioned API returns a retryable updating problem", async () => {
    setReleaseState(`verify:${DEPLOYMENT}`);
    const response = await releaseMaintenance(
      new Request(`${SITE}/api/v1/quests`, { method: "POST" }),
    );

    expect(response?.status).toBe(HTTP_STATUS.serviceUnavailable);
    await expect(response?.json()).resolves.toStrictEqual({
      error: {
        code: "updating",
        message: "App is updating, try again in a few minutes.",
        retryable: true,
      },
    });
  });

  test("a native form submission returns to its page with an updating notice", async () => {
    setReleaseState(`closed:${DEPLOYMENT}`);
    const submission = await releaseMaintenance(
      new Request(`${SITE}/quests?section=tasks`, {
        method: "POST",
        headers: { accept: "text/html" },
      }),
    );

    expect(submission?.status).toBe(HTTP_STATUS.seeOther);
    expect(submission?.headers.get("location")).toBe(
      `${SITE}/quests?section=tasks&submission=updating`,
    );
  });

  test("smoke requests wait for verification and cannot write", async () => {
    const url = `${SITE}/login`;
    const headers = new Headers({ [SMOKE_HEADER]: BYPASS });
    setReleaseState(`closed:${DEPLOYMENT}`);

    expect(
      (await releaseMaintenance(new Request(url, { headers })))?.status,
    ).toBe(HTTP_STATUS.serviceUnavailable);

    setReleaseState(`verify:${DEPLOYMENT}`);

    await expect(
      releaseMaintenance(new Request(url, { headers })),
    ).resolves.toBeUndefined();
    expect(
      (await releaseMaintenance(new Request(url, { headers, method: "POST" })))
        ?.status,
    ).toBe(HTTP_STATUS.serviceUnavailable);
    expect(
      (
        await releaseMaintenance(
          new Request(`${SITE}/api/zotero/callback`, { headers }),
        )
      )?.status,
    ).toBe(HTTP_STATUS.serviceUnavailable);
  });

  test("only the open deployment can write and it still answers probes", async () => {
    const request = new Request(SITE, { method: "POST" });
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

    expect(gate?.status).toBe(HTTP_STATUS.serviceUnavailable);
    expect(gate?.headers.get("x-project-buddy-release")).toBe(
      `${DEPLOYMENT} open:${DEPLOYMENT}`,
    );
  });

  test("missing config refuses writes in production", async () => {
    vi.stubEnv("RELEASE_CONFIG_URL", undefined);
    const request = new Request(SITE, { method: "POST" });

    expect((await releaseMaintenance(request))?.status).toBe(
      HTTP_STATUS.serviceUnavailable,
    );
    await expect(
      releaseMaintenance(new Request(SITE)),
    ).resolves.toBeUndefined();

    vi.stubEnv("VERCEL_ENV", "preview");

    await expect(releaseMaintenance(request)).resolves.toBeUndefined();
  });
});
