"use client";

import {
  type JSX,
  type ReactNode,
  startTransition,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useTransition,
} from "react";
import { MessageComposer } from "@/components/performance-controls.tsx";
import {
  PerformanceStartContext,
  usePerformanceStart,
} from "@/components/performance-start.ts";
import { Heading } from "@/components/ui/typography.tsx";
import { updatingMessage } from "@/errors/action-error.ts";
import {
  newPerformanceId,
  type PerformanceId,
  type QuestId,
  type UserId,
} from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { startPerformanceAction } from "@/performances/performance-actions.ts";
import type { Performance } from "@/performances/performance-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";

interface Stage {
  readonly questId: QuestId;
  readonly viewer: UserId;
  readonly author: string;
  readonly today: LocalDate | undefined;
}

function RunningPerformance({
  performance,
  stage,
  answered,
  given,
  children,
}: {
  readonly performance: Performance;
  readonly stage: Stage;
  readonly answered: readonly string[];
  readonly given: readonly number[];
  readonly children: ReactNode;
}): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { focusStarted } = usePerformanceStart();
  useLayoutEffect(() => {
    if (headingRef.current !== null) {
      focusStarted(performance.id, headingRef.current);
    }
  }, [focusStarted, performance.id]);

  return (
    <section
      aria-label={performance.rite.name}
      className="bg-(color:--content-surface) bg-(image:--frame-decoration) flex min-w-0 flex-col gap-4 rounded-box border border-line/70 p-4 sm:p-6"
    >
      <Heading ref={headingRef} tabIndex={-1}>
        {performance.rite.name}
      </Heading>
      <MessageComposer
        key={performance.id}
        questId={stage.questId}
        performance={performance}
        viewer={stage.viewer}
        author={stage.author}
        today={stage.today}
        answered={answered}
        given={given}
      >
        {children}
      </MessageComposer>
    </section>
  );
}

// All the scrolls on this quest share one pending start. The heading receives
// focus when the server's page shows the performance this browser started.
function PerformanceStarts({
  questId,
  children,
}: {
  readonly questId: QuestId;
  readonly children: ReactNode;
}): JSX.Element {
  const [starting, startRequest] = useTransition();
  const pendingRef = useRef<boolean>(false);
  const focusIdRef = useRef<PerformanceId | undefined>(undefined);
  const focusStarted = useCallback(
    (id: PerformanceId, heading: HTMLElement): void => {
      if (focusIdRef.current === id) {
        focusIdRef.current = undefined;
        // The composer scrolls into view on mount.
        heading.focus({ preventScroll: true });
      }
    },
    [],
  );
  const start = useCallback(
    (
      riteId: string,
      listId: ListId,
      refused: (problem: string) => void,
    ): boolean => {
      if (pendingRef.current || starting) {
        return false;
      }
      const id = newPerformanceId();
      focusIdRef.current = id;
      pendingRef.current = true;
      startRequest(async () => {
        let problem: string | undefined;
        try {
          problem = await startPerformanceAction({
            id,
            questId,
            riteId,
            listId,
          });
        } catch (error) {
          problem = updatingMessage(error) ?? PERFORMANCE_COPY.unavailable;
        } finally {
          pendingRef.current = false;
        }
        if (problem !== undefined) {
          focusIdRef.current = undefined;
          const why = problem;
          startTransition(() => {
            refused(why);
          });
        }
      });
      return true;
    },
    [questId, starting],
  );
  const value = useMemo(
    () => ({ starting, start, focusStarted }),
    [starting, start, focusStarted],
  );
  return (
    <PerformanceStartContext value={value}>
      <span className="sr-only" role="status">
        {starting === true && PERFORMANCE_COPY.starting}
      </span>
      {children}
    </PerformanceStartContext>
  );
}

export { PerformanceStarts, RunningPerformance };
