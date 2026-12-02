"use client";

import { createContext, use } from "react";
import type { QuestId, UserId } from "@/ids.ts";
import type { List } from "@/lists/list-store.ts";
import type { Performance } from "@/performances/performance-store.ts";
import type { Rite } from "@/rites/rite.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

// Who is on the quest page, which a performance's composer needs.
interface Stage {
  readonly questId: QuestId;
  readonly viewer: UserId;
  readonly author: string;
  // The quest's today, which a message's date starts on.
  readonly today: LocalDate | undefined;
}

interface PerformanceStart {
  // The performance started before the server has saved it.
  readonly started: Performance | undefined;
  readonly stage: Stage;
  // Starts the rite on the list at once. refused runs, with why, when the
  // server refuses it, which takes the performance away again.
  readonly start: (
    rite: Rite,
    list: Pick<List, "id" | "name" | "type">,
    refused: (problem: string) => void,
  ) => void;
}

// The quest page's performances (running-performance.tsx).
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

export type { PerformanceStart, Stage };
export { PerformanceStartContext, usePerformanceStart };
