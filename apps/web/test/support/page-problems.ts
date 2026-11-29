import type { BrowserContext, Page } from "@playwright/test";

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

// Records each error page logs to its console or throws uncaught, except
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
      problems.push(`${page.url()} threw: ${error.message}`);
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error" && !leaving.has(page)) {
      problems.push(`${page.url()} logged: ${message.text()}`);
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
  context.on("page", (page) => watchForProblems(page, problems, leaving));
  return problems;
}

export { watchPageProblems };
