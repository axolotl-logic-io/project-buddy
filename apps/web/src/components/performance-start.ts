"use client";

import { createContext, use } from "react";
import type { PerformanceId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";

interface PerformanceStart {
  readonly starting: boolean;
  readonly start: (
    riteId: string,
    listId: ListId,
    refused: (problem: string) => void,
  ) => boolean;
  readonly focusStarted: (id: PerformanceId, heading: HTMLElement) => void;
}

const PerformanceStartContext = createContext<PerformanceStart | undefined>(
  undefined,
);
PerformanceStartContext.displayName = "Performance Start";

function usePerformanceStart(): PerformanceStart {
  const start = use(PerformanceStartContext);
  if (start === undefined) {
    throw new Error("A performance starts only on a quest page");
  }
  return start;
}

export { PerformanceStartContext, usePerformanceStart };
