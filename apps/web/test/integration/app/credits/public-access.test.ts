import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";
import { proxy } from "@/proxy.ts";
import { HTTP_STATUS } from "@/shared/domain/http-status.ts";

describe("public access", () => {
  test("opens Credits without a session", async () => {
    const response = await proxy(new NextRequest("http://localhost/credits"));

    expect(response.status).toBe(HTTP_STATUS.ok);
    expect(response.headers.get("location")).toBeNull();
  });
});
