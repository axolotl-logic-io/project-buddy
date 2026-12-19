import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";
import { PUT } from "@/app/api/appearance/route.ts";
import { proxy } from "@/proxy.ts";
import { HTTP_STATUS } from "@/shared/domain/http-status.ts";
import { APPEARANCE_PREFERENCE_PATH } from "@/shared/presentation/themes/theme-choice.ts";

const SITE = "http://localhost:3000";

function preference(origin: string, theme: string): NextRequest {
  return new NextRequest(new URL(APPEARANCE_PREFERENCE_PATH, SITE), {
    method: "PUT",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ theme }),
  });
}

describe("appearance", () => {
  test("a signed-out visitor can save a theme", async () => {
    expect((await proxy(preference(SITE, "espresso-leather"))).status).toBe(
      HTTP_STATUS.ok,
    );

    const response = await PUT(preference(SITE, "espresso-leather"));

    expect(response.status).toBe(HTTP_STATUS.noContent);

    const cookie = response.headers.get("set-cookie");

    expect(cookie).toContain("theme=espresso-leather");
    expect(cookie).toContain("Path=/");
    expect(cookie?.toLowerCase()).toContain("samesite=lax");
  });

  test("refuses other origins and unknown themes", async () => {
    const [foreign, invalid] = await Promise.all([
      PUT(preference("https://elsewhere.example", "espresso-leather")),
      PUT(preference(SITE, "unknown")),
    ]);

    expect(foreign.status).toBe(HTTP_STATUS.forbidden);
    expect(foreign.headers.has("set-cookie")).toBe(false);
    expect(invalid.status).toBe(HTTP_STATUS.badRequest);
    expect(invalid.headers.has("set-cookie")).toBe(false);
  });
});
