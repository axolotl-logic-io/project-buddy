import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";
import { HTTP_STATUS } from "@/http-status.ts";
import { middleware } from "@/middleware.ts";

describe("public access", () => {
  test("opens Credits without a session", async () => {
    const response = await middleware(
      new NextRequest("http://localhost/credits"),
    );

    expect(response.status).toBe(HTTP_STATUS.ok);
    expect(response.headers.get("location")).toBeNull();
  });
});
