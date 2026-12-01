import { expect, test } from "@playwright/test";
import { z } from "zod";
import { readZoteroOrigins } from "@/env.ts";
import { HTTP_STATUS } from "@/http-status.ts";

const PUBLIC_FILE = "/icons/favicon.svg";
const MANIFEST = "/manifest.webmanifest";
const PROBE_TIMEOUT_MS = 5000;
const MANIFEST_RESULT = z.object({
  url: z.url(),
  errors: z.array(z.unknown()),
  data: z.string().optional(),
});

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

test("the manifest accepts a Chromium fetch from this site alone", async ({
  baseURL,
  context,
  page,
}, { project }) => {
  const manifest = new URL(MANIFEST, baseURL);
  const foreign = await fetch(manifest, {
    headers: {
      "sec-fetch-dest": "manifest",
      "sec-fetch-site": "same-origin",
      referer: "http://localhost/",
    },
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  });
  expect(foreign.status).toBe(HTTP_STATUS.notFound);

  // Allow regular page requests through with the run header, then ask
  // Chromium to load the manifest as it does during a DevTools audit.
  await context.setExtraHTTPHeaders({});
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.url() === manifest.href) {
      await route.continue();
      return;
    }
    await route.continue({
      headers: { ...request.headers(), ...project.use.extraHTTPHeaders },
    });
  });
  await page.goto("/login");
  const session = await context.newCDPSession(page);
  try {
    const result = MANIFEST_RESULT.parse(
      await session.send("Page.getAppManifest"),
    );
    expect(result.url).toBe(manifest.href);
    expect(result.errors).toEqual([]);
    expect(result.data).toBeDefined();
  } finally {
    await session.detach();
  }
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
