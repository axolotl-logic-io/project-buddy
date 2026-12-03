import type { BrowserContext, ConsoleMessage, Page } from "@playwright/test";

// What a document tells the runner about itself.
type DocumentMark = "started" | "leaving";

declare global {
  // The binding watchPageProblems gives every page of its context.
  function markPageDocument(mark: DocumentMark): Promise<void>;
}

// Runs in the page, at the start of every document, before its own
// scripts. beforeunload comes before the browser cancels the document's
// requests.
function markDocument(): void {
  globalThis.markPageDocument("started").catch(() => undefined);
  globalThis.addEventListener("beforeunload", () => {
    globalThis.markPageDocument("leaving").catch(() => undefined);
  });
}

// WebKit on Linux logs this error itself, from no script, for the quest
// page's viewport. Chrome on Android resizes the page for the on-screen
// keyboard by that key; WebKit ignores the key, which harms nothing.
const WEBKIT_IGNORED_VIEWPORT_KEY =
  'Viewport argument key "interactive-widget" not recognized and ignored.';

// Whether WebKit logged that it ignores interactive-widget. A script's
// console call always passes arguments; WebKit's own message has none.
function isWebKitViewportNotice(page: Page, message: ConsoleMessage): boolean {
  return (
    page.context().browser()?.browserType().name() === "webkit" &&
    message.text() === WEBKIT_IGNORED_VIEWPORT_KEY &&
    message.args().length === 0
  );
}

// Records each error page logs to its console, with where it was logged, or
// throws uncaught, with its stack, so a failure names its source, except
// from a document the browser is leaving. WebKit cancels that document's
// requests and rejects them inside it, where the user sees nothing:
// Next.js's prefetches, or a Server Action that sends Next.js's router to
// its error boundary. Chromium never runs that document's scripts again.
function watchForProblems(
  page: Page,
  problems: string[],
  leaving: WeakSet<Page>,
): void {
  page.on("pageerror", (error) => {
    if (!leaving.has(page)) {
      problems.push(`${page.url()} threw: ${error.stack ?? error.message}`);
    }
  });
  page.on("console", (message) => {
    if (isWebKitViewportNotice(page, message)) {
      return;
    }
    if (message.type() === "error" && !leaving.has(page)) {
      const { url, lineNumber, columnNumber } = message.location();
      problems.push(
        `${page.url()} logged: ${message.text()}\n    at ${url}:${lineNumber.toString(10)}:${columnNumber.toString(10)}`,
      );
    }
  });
}

// Returns the live record of errors from every page in the context.
async function watchPageProblems(
  context: BrowserContext,
): Promise<readonly string[]> {
  const problems: string[] = [];
  const leaving = new WeakSet<Page>();
  await context.exposeBinding(
    "markPageDocument",
    ({ page, frame }, mark: DocumentMark): void => {
      if (frame !== page.mainFrame()) {
        return;
      }
      if (mark === "leaving") {
        leaving.add(page);
      } else {
        leaving.delete(page);
      }
    },
  );
  await context.addInitScript(markDocument);
  for (const page of context.pages()) {
    watchForProblems(page, problems, leaving);
  }
  context.on("page", (page) => {
    watchForProblems(page, problems, leaving);
  });
  return problems;
}

export { watchPageProblems };
