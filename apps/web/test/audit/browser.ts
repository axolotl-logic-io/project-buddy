import { createHash, X509Certificate } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices, type Page } from "@playwright/test";
import type {
  Browser,
  CDPSession,
  Page as LighthousePage,
} from "puppeteer-core";
import { z } from "zod";
import { playwrightCertificatePath } from "../../scripts/test-env/suite-environment.ts";
import { watchPageProblems } from "../support/page-problems.ts";
import { testClientHeaders } from "../support/playwright/fixtures.ts";
import { scratchDirectory } from "../support/scratch-directory.mts";
import type { Profile } from "./options.ts";

interface AuditBrowser {
  readonly page: Page;
  readonly lighthousePage: LighthousePage;
  readonly network: CDPSession;
  readonly problems: readonly string[];
  readonly version: string;
}

async function withAuditBrowser(
  profile: Profile,
  baseUrl: string,
  clientAddress: string,
  audit: (browser: AuditBrowser) => Promise<void>,
): Promise<void> {
  const certificate = new X509Certificate(
    await readFile(playwrightCertificatePath()),
  );
  const publicKey = certificate.publicKey.export({
    format: "der",
    type: "spki",
  });
  const pin = createHash("sha256").update(publicKey).digest("base64");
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
      args: [
        "--remote-debugging-port=0",
        `--ignore-certificate-errors-spki-list=${pin}`,
      ],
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
      await audit({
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

export { withAuditBrowser };
