import type { Page, Request } from "@playwright/test";
import { test as base } from "./fixtures.ts";

interface HeldRequests {
  readonly requested: Promise<void>;
  readonly release: () => void;
}

type HoldRequests = (
  match: Parameters<Page["route"]>[0],
  shouldHold?: (request: Request) => boolean,
) => Promise<HeldRequests>;

interface RequestFixtures {
  readonly holdRequests: HoldRequests;
}

// Pause matching requests before they reach the server. Releasing a hold
// lets every request through. Teardown releases outstanding holds and drains
// the handlers even when a test fails before reaching the release.
async function useRequestHolds(
  { page }: { page: Page },
  use: (holdRequests: HoldRequests) => Promise<void>,
): Promise<void> {
  const releases: (() => void)[] = [];
  try {
    await use(async (match, shouldHold): Promise<HeldRequests> => {
      const requested = Promise.withResolvers<void>();
      const released = Promise.withResolvers<void>();
      releases.push(released.resolve);
      await page.route(match, async (route) => {
        if (shouldHold?.(route.request()) ?? true) {
          requested.resolve();
          await released.promise;
        }
        await route.fallback();
      });
      return { requested: requested.promise, release: released.resolve };
    });
  } finally {
    for (const release of releases) {
      release();
    }
    await page.unrouteAll({ behavior: "wait" });
  }
}

const test = base.extend<RequestFixtures>({ holdRequests: useRequestHolds });

export { test };
