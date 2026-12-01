import { expect, test } from "@playwright/test";
import { readZoteroOrigins } from "@/env.ts";
import { HTTP_STATUS } from "@/http-status.ts";

const PUBLIC_FILE = "/icons/favicon.svg";
const PROBE_TIMEOUT_MS = 5000;

test("the built site only serves the test runner's requests", async ({
  baseURL,
  request,
}) => {
  const unmarked = await fetch(new URL(PUBLIC_FILE, baseURL), {
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  });
  expect(unmarked.status).toBe(HTTP_STATUS.notFound);
  const marked = await request.get(PUBLIC_FILE);
  expect(marked.status()).toBe(HTTP_STATUS.ok);
});

test("the Zotero fake rejects requests outside the run's URL prefix", async () => {
  const { api } = readZoteroOrigins();
  const response = await fetch(new URL("/_fake/users", api), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "port probe" }),
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  });
  expect(response.status).toBe(HTTP_STATUS.notFound);
});
