import { ReadonlyURLSearchParams } from "next/dist/client/components/readonly-url-search-params.js";
// Where the timer's setup navigates in a browser test. A test file mocks
// next/navigation with it:
//   vi.mock(import("next/navigation"), () => import("../../support/timer/timer-router.ts"));
import { vi } from "vitest";

import { createRouter } from "../../component-integration/components/router-test-kit.ts";

const push = vi.fn<(href: string) => void>();
const timerRouter: ReturnType<typeof createRouter> & { push: typeof push } = {
  ...createRouter({ push }),
  push,
};

function router(): typeof timerRouter {
  return timerRouter;
}

function pathname(): string {
  return "/timer";
}

function searchParams(): ReadonlyURLSearchParams {
  return new ReadonlyURLSearchParams();
}

export {
  pathname as usePathname,
  router as useRouter,
  searchParams as useSearchParams,
  timerRouter,
};
