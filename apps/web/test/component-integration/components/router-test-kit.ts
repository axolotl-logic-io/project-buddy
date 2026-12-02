// For tests that render ChatView, which refreshes the page through the App
// Router: a stand-in for next/navigation, which a test file mounts with
//   vi.mock("next/navigation", () => import("./router-test-kit.ts"));
// and whose refresh and replace record each call.
import { vi } from "vitest";

const refresh = vi.fn<() => void>();
const push = vi.fn<(href: string) => void>();
const replace = vi.fn<(href: string) => void>();

function useRouter(): {
  refresh: () => void;
  push: (href: string) => void;
  replace: (href: string) => void;
} {
  return { refresh, push, replace };
}

const usePathname = vi.fn<() => string>(() => "/");
const useSearchParams = vi.fn<() => URLSearchParams>(
  () => new URLSearchParams(),
);

export { refresh, replace, usePathname, useRouter, useSearchParams };
