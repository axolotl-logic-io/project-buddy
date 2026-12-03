import { describe, expect, test, vi } from "vitest";
import { smokeChecks } from "../../../../scripts/release/smoke-checks.ts";

describe("smoke checks", () => {
  test("rejects an appearance texture redirected to sign-in", async () => {
    const failures = await smokeChecks(
      "https://example.test",
      (url: string): Promise<Response> => {
        if (new URL(url).pathname === "/textures/ivory-vellum.webp") {
          return Promise.resolve(
            new Response(null, {
              status: 307,
              headers: { location: "/login" },
            }),
          );
        }
        return Promise.resolve(new Response(null, { status: 503 }));
      },
    );

    expect(failures).toContain(
      "GET /textures/ivory-vellum.webp: answered 307, expected 200",
    );
  });

  test.each(["ivory-vellum", "soot-brass", "espresso-leather"])(
    "requires the %s material to be publicly served as WebP",
    async (material) => {
      const path = `/textures/${material}.webp`;
      const failures = await smokeChecks(
        "https://example.test",
        (url: string): Promise<Response> => {
          if (new URL(url).pathname === path) {
            return Promise.resolve(
              new Response("sign in", {
                headers: { "content-type": "text/html" },
              }),
            );
          }
          return Promise.resolve(new Response(null, { status: 503 }));
        },
      );

      expect(failures).toContain(`GET ${path}: expected a WebP image`);
    },
  );

  test("reads or cancels every response body, so no connection stays open", async () => {
    const responses: Response[] = [];
    await smokeChecks("https://example.test", (): Promise<Response> => {
      const response = new Response("body", { status: 200 });
      responses.push(response);
      return Promise.resolve(response);
    });

    expect(responses.length).toBeGreaterThan(0);
    expect(responses.filter((response) => !response.bodyUsed)).toStrictEqual(
      [],
    );
  });

  test("reports an expired request deadline and continues checking", async () => {
    const deadline = vi.spyOn(AbortSignal, "timeout");
    deadline.mockReturnValueOnce(
      AbortSignal.abort(new DOMException("Deadline expired", "TimeoutError")),
    );
    try {
      const failures = await smokeChecks(
        "https://example.test",
        async (_url: string, { signal }: RequestInit): Promise<Response> => {
          await Promise.resolve();
          signal?.throwIfAborted();
          return new Response(null, { status: 503 });
        },
      );

      expect(failures).toContain(
        "GET /login: request failed: Deadline expired",
      );
      expect(failures).toContain("GET /api/v1/me: answered 503, expected 401");
    } finally {
      deadline.mockRestore();
    }
  });
});
