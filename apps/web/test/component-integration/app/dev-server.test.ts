// `next dev` on the site's routes answers its first request, with no file
// changed after it starts. It runs on a copy of the site, so it never meets
// the checkout's own development server or its lock.
import { describe, expect, test } from "vitest";
import { HTTP_STATUS } from "../../../src/http-status.ts";
import { withDevelopmentServer } from "./dev-server-test-kit.ts";

// Copy the fixture, start Next.js and serve the first request to each page.
const TEST_TIMEOUT_MS = 90_000;
// A public file: the server answers it without compiling a page or reaching
// the database.
const PUBLIC_FILE = "/icons/favicon.svg";
const DARK_DOCUMENT = /<html\b[^>]*\bdata-mode="dark"/u;

describe("dev server", () => {
  test.for(["localhost", "127.0.0.1"])(
    "the development server on %s serves public files and complete pages without a file change",
    { timeout: TEST_TIMEOUT_MS },
    async (hostname, { signal }) => {
      expect.hasAssertions();

      await withDevelopmentServer(
        { hostname, signal },
        async (origin): Promise<void> => {
          const response = await fetch(`${origin}${PUBLIC_FILE}`, {
            signal,
          });

          expect(response.ok).toBe(true);

          const direct = await fetch(`${origin}/document/login`, {
            headers: { cookie: "pb-complete-page=true" },
            redirect: "manual",
            signal,
          });

          expect(direct.status).toBe(HTTP_STATUS.notFound);

          const login = await fetch(`${origin}/login`, {
            headers: { cookie: "pb-complete-page=true; theme=parchment.dark" },
            redirect: "manual",
            signal,
          });

          expect(login.status).toBe(HTTP_STATUS.ok);

          const html = await login.text();

          expect(html).toMatch(DARK_DOCUMENT);
          expect(html).toContain(">Email me a link</button>");
        },
      );
    },
  );
});
