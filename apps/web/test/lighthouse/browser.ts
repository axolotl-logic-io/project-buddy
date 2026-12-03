import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices, type Page } from "@playwright/test";
import type {
  Browser,
  CDPSession,
  Page as LighthousePage,
} from "puppeteer-core";
import { z } from "zod";
import { chromiumCertificateArgument } from "../../scripts/test-env/chromium-certificate.ts";
import { watchPageProblems } from "../support/page-problems.ts";
import { testClientHeaders } from "../support/playwright/fixtures.ts";
import type { Profile } from "./options.ts";

interface LighthouseBrowser {
  readonly page: Page;
  readonly lighthousePage: LighthousePage;
  readonly network: CDPSession;
  readonly problems: readonly string[];
  readonly version: string;
}

async function withLighthouseBrowser(
  profile: Profile,
  baseUrl: string,
  clientAddress: string,
  lighthouse: (browser: LighthouseBrowser) => Promise<void>,
): Promise<void> {
  // Playwright loads this file as CommonJS; the kit is an ES module.
  const { scratchDirectory } = await import("../support/scratch-directory.mts");
  const directory = scratchDirectory("project-buddy-chromium");
  try {
    let device = devices["Desktop Chrome"];
    if (profile === "phone") {
      device = devices["Pixel 7"];
    }
    const context = await chromium.launchPersistentContext(directory, {
      ...device,
      channel: "chromium",
      baseURL: baseUrl,
      args: ["--remote-debugging-port=0", await chromiumCertificateArgument()],
      extraHTTPHeaders: testClientHeaders(clientAddress),
    });
    let puppeteer: Browser | undefined;
    try {
      const problems = await watchPageProblems(context);
      const [page] = context.pages();
      const address = await readFile(
        join(directory, "DevToolsActivePort"),
        "utf8",
      );
      const [port] = address.split("\n");
      const { connect } = await import("puppeteer-core");
      puppeteer = await connect({
        browserURL: `http://127.0.0.1:${z.coerce.number().int().positive().parse(port)}`,
        defaultViewport: null,
      });
      const [lighthousePage, extraPage] = await puppeteer.pages();
      if (
        page === undefined ||
        lighthousePage === undefined ||
        extraPage !== undefined
      ) {
        throw new Error("browser check: expected one shared Chromium tab");
      }
      await lighthouse({
        page,
        lighthousePage,
        network: await lighthousePage.createCDPSession(),
        problems,
        version: await puppeteer.version(),
      });
    } finally {
      await puppeteer?.disconnect();
      await context.close();
    }
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

export { withLighthouseBrowser };
