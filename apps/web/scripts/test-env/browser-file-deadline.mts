import { clearTimeout, setTimeout } from "node:timers";
import type { BrowserProvider, TestProject } from "vitest/node";

// A file includes module loading and all its tests and hooks. Each test
// and hook still has its own timeout in the page.
const BROWSER_FILE_TIMEOUT_MS = 120_000;
const PAGE_CLOSE_GRACE_MS = 1000;
const timedOutProviders = new WeakSet<BrowserProvider>();

// Let Vitest close its pages and contexts first. If a stuck page blocks
// that cleanup, Playwright can close and force-stop its own browser.
function closeAfterFileTimeout(project: TestProject): void {
  const provider = project.browser?.provider;
  const options = project.config.browser.provider?.options;
  if (
    provider?.name !== "playwright" ||
    options === undefined ||
    ("connectOptions" in options && options.connectOptions !== undefined) ||
    !("browser" in provider) ||
    timedOutProviders.has(provider)
  ) {
    return;
  }
  const { browser } = provider;
  if (
    typeof browser !== "object" ||
    browser === null ||
    !("close" in browser) ||
    typeof browser.close !== "function"
  ) {
    return;
  }
  timedOutProviders.add(provider);
  const close = provider.close.bind(provider);
  const closeBrowser: () => Promise<void> = browser.close.bind(browser);
  provider.close = async (): Promise<void> => {
    const fallback = setTimeout(() => {
      closeBrowser().catch((error: unknown) => {
        project.vitest.logger.warn(
          `Failed to close the browser for [${project.name}]: ${String(error)}`,
        );
      });
    }, PAGE_CLOSE_GRACE_MS).unref();
    try {
      // A provider with a stuck page cannot be handed to another project.
      await close();
    } finally {
      clearTimeout(fallback);
    }
  };
}

async function withBrowserFileDeadline(
  project: TestProject,
  file: string,
  send: () => Promise<unknown>,
  abort: (error: Error) => void,
): Promise<unknown> {
  const started = performance.now();
  const deadline = setTimeout(() => {
    const elapsed = Math.round(performance.now() - started);
    closeAfterFileTimeout(project);
    abort(
      new Error(
        `Browser file timed out after ${elapsed}ms [${project.name}] ${file}`,
      ),
    );
  }, BROWSER_FILE_TIMEOUT_MS).unref();
  try {
    return await send();
  } finally {
    clearTimeout(deadline);
  }
}

export { withBrowserFileDeadline };
