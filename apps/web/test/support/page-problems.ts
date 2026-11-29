import type { BrowserContext, Page } from "@playwright/test";

// Records each error page logs to its console, with where it was logged, or
// throws uncaught, with its stack, so a failure names its source.
function watchForProblems(page: Page, problems: string[]): void {
  page.on("pageerror", (error) => {
    problems.push(`${page.url()} threw: ${error.stack ?? error.message}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      const { url, lineNumber, columnNumber } = message.location();
      problems.push(
        `${page.url()} logged: ${message.text()}\n    at ${url}:${lineNumber}:${columnNumber}`,
      );
    }
  });
}

// Returns the live record of errors from every page in the context.
function watchPageProblems(context: BrowserContext): readonly string[] {
  const problems: string[] = [];
  for (const page of context.pages()) {
    watchForProblems(page, problems);
  }
  context.on("page", (page) => watchForProblems(page, problems));
  return problems;
}

export { watchPageProblems };
