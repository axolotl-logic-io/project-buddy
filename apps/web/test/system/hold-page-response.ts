import type { Page, Request } from "@playwright/test";

interface HeldResponse {
  readonly start: (action: () => Promise<void>) => Promise<void>;
  readonly release: () => void;
}

// Holds the destination's response until the test has checked the page
// in progress. Always drains the interception before returning.
async function holdPageResponse(
  page: Page,
  destination: RegExp,
  check: (response: HeldResponse) => Promise<void>,
): Promise<void> {
  const requested = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route(destination, async (route) => {
    // Hold the navigation response. A speculative response can be canceled
    // by the router as soon as the navigation finishes.
    if ((await route.request().headerValue("next-router-prefetch")) !== null) {
      await route.fulfill({ status: 204 });
      return;
    }
    const response = await route.fetch();
    requested.resolve();
    await release.promise;
    await route.fulfill({ response });
  });

  let actionFinished: Promise<void> | undefined;
  function start(action: () => Promise<void>): Promise<void> {
    actionFinished = action();
    return Promise.race([
      requested.promise,
      actionFinished.then(() => requested.promise),
    ]);
  }

  try {
    await check({ start, release: release.resolve });
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: "wait" });
    await Promise.allSettled([actionFinished]);
  }
  await actionFinished;
}

interface HeldAction {
  readonly requested: Promise<Request>;
  readonly answer: (reply: "continue" | "abort") => void;
}

// Holds the next Server Action until the test has checked the page in progress.
async function holdServerAction<T>(
  page: Page,
  inspect: (action: HeldAction) => Promise<T>,
): Promise<T> {
  const requested = Promise.withResolvers<Request>();
  const answer = Promise.withResolvers<"continue" | "abort">();
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (
      request.method() !== "POST" ||
      (await request.headerValue("next-action")) === null
    ) {
      await route.fallback();
      return;
    }
    requested.resolve(request);
    if ((await answer.promise) === "abort") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  try {
    return await inspect({
      requested: requested.promise,
      answer: answer.resolve,
    });
  } finally {
    answer.resolve("abort");
    await page.unrouteAll({ behavior: "wait" });
  }
}

export { holdPageResponse, holdServerAction };
