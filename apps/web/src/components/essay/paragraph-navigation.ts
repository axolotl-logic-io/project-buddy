"use client";

import { type RefObject, useEffect, useLayoutEffect } from "react";

type LeaveTarget =
  | { readonly kind: "route"; readonly href: string }
  | { readonly kind: "history"; readonly delta: number };

function historyIndex(): number | undefined {
  const view = document.defaultView;
  if (view === null || !("navigation" in view)) {
    return undefined;
  }
  const { navigation } = view;
  if (
    typeof navigation === "object" &&
    navigation !== null &&
    "currentEntry" in navigation
  ) {
    const { currentEntry } = navigation;
    if (
      typeof currentEntry === "object" &&
      currentEntry !== null &&
      "index" in currentEntry &&
      typeof currentEntry.index === "number"
    ) {
      return currentEntry.index;
    }
  }
  return undefined;
}

function useDraftNavigation(
  dirty: boolean,
  bypassRef: RefObject<boolean>,
  ask: (target: LeaveTarget) => void,
): void {
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const original = globalThis.location.href;
    const originalIndex = historyIndex();
    const originalState: unknown = globalThis.history.state;

    function unload(event: BeforeUnloadEvent): void {
      if (!bypassRef.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    }

    function follow(event: MouseEvent): void {
      if (
        bypassRef.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (
        link === null ||
        (link.target !== "" && link.target !== "_self") ||
        link.hasAttribute("download")
      ) {
        return;
      }
      const url = new URL(link.href);
      if (
        url.origin !== globalThis.location.origin ||
        (url.pathname === globalThis.location.pathname &&
          url.search === globalThis.location.search)
      ) {
        return;
      }
      event.preventDefault();
      ask({ kind: "route", href: url.pathname + url.search + url.hash });
    }

    function traverse(event: PopStateEvent): void {
      if (bypassRef.current || globalThis.location.href === original) {
        return;
      }
      const destination = new URL(globalThis.location.href);
      const currentIndex = historyIndex();
      event.stopImmediatePropagation();
      if (
        currentIndex !== undefined &&
        originalIndex !== undefined &&
        currentIndex !== originalIndex
      ) {
        const delta = currentIndex - originalIndex;
        globalThis.history.go(-delta);
        ask({ kind: "history", delta });
      } else {
        globalThis.history.pushState(originalState, "", original);
        ask({
          kind: "route",
          href: destination.pathname + destination.search + destination.hash,
        });
      }
    }

    globalThis.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    globalThis.addEventListener("popstate", traverse, true);
    return (): void => {
      globalThis.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
      globalThis.removeEventListener("popstate", traverse, true);
    };
  }, [ask, bypassRef, dirty]);
}

function useParagraphViewport(): void {
  useLayoutEffect(() => {
    const viewport = globalThis.visualViewport;
    if (viewport === null) {
      return;
    }
    const root = document.documentElement;
    const property = "--paragraph-keyboard-inset";
    function updateInset(): void {
      if (viewport !== null) {
        const inset = Math.max(
          0,
          globalThis.innerHeight - viewport.height - viewport.offsetTop,
        );
        root.style.setProperty(property, `${inset}px`);
      }
    }
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    globalThis.addEventListener("resize", updateInset);
    return (): void => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
      globalThis.removeEventListener("resize", updateInset);
      root.style.removeProperty(property);
    };
  }, []);
}

export type { LeaveTarget };
export { useDraftNavigation, useParagraphViewport };
