// App Router state used by component integration tests. Unexpected methods
// fail so tests exercise only the navigation they deliberately provide.

import { ReadonlyURLSearchParams } from "next/dist/client/components/readonly-url-search-params.js";
import type { useRouter as useNextRouter } from "next/navigation";
import { vi } from "vitest";

type AppRouter = ReturnType<typeof useNextRouter>;

function unexpectedNavigation(): never {
  throw new Error("Configure the router method used by this test");
}

function createRouter(overrides: Partial<AppRouter>): AppRouter {
  return {
    back: unexpectedNavigation,
    forward: unexpectedNavigation,
    refresh: unexpectedNavigation,
    push: unexpectedNavigation,
    replace: unexpectedNavigation,
    prefetch: unexpectedNavigation,
    bfcacheId: "test-route",
    ...overrides,
  };
}

const refresh = vi.fn<AppRouter["refresh"]>();
const push = vi.fn<AppRouter["push"]>();
const replace = vi.fn<AppRouter["replace"]>();

function router(): AppRouter {
  return createRouter({ refresh, push, replace });
}

const usePathname = vi.fn<() => string>(() => "/");
const useSearchParams = vi.fn<() => ReadonlyURLSearchParams>(
  () => new ReadonlyURLSearchParams(),
);

export {
  createRouter,
  push,
  refresh,
  replace,
  router as useRouter,
  usePathname,
  useSearchParams,
};
