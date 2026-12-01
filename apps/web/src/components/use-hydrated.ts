// Whether the page is in the browser and hydrated: false while the server
// renders and while the browser hydrates its HTML, true from then on.
import { useSyncExternalStore } from "react";

function subscribeToNothing(): () => void {
  return (): void => {
    // Whether the page is hydrated never changes once it is.
  };
}

function hydrated(): boolean {
  return true;
}

function notHydrated(): boolean {
  return false;
}

function useHydrated(): boolean {
  return useSyncExternalStore(subscribeToNothing, hydrated, notHydrated);
}

// The value of SETTLING_ATTRIBUTE for an element that changes once it has
// hydrated: set while it shows the server's HTML. React renders a hydrated
// part again at once with what only the browser knows, such as the screen's
// width or a stored draft, as a synchronous update, and runs that render's
// effects before it returns. So by the time the attribute has gone, the
// element shows what it will keep showing, and a panel it restores is open.
function useSettling(): "" | undefined {
  const isHydrated = useHydrated();
  if (isHydrated) {
    return undefined;
  }
  return "";
}

// The attribute HydrationMark (hydration-mark.tsx) puts on <html> once the
// site layout has hydrated. Tests wait for it before they use a control that
// works only with its handlers.
const HYDRATED_ATTRIBUTE = "data-hydrated";

// The attribute an element has until it has hydrated and made the change
// that hydrating makes (useSettling). The page's parts hydrate one by one,
// after the load event, so tests that read the whole page, such as the
// accessibility scans, wait until no element has it (settled, in
// test/support/stable/playwright.ts).
const SETTLING_ATTRIBUTE = "data-settling";

export { HYDRATED_ATTRIBUTE, SETTLING_ATTRIBUTE, useHydrated, useSettling };
