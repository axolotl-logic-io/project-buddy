import type { Route } from "next";
import {
  startTransition,
  useCallback,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { updatingMessage } from "@/errors/action-error.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

interface ActionLink {
  readonly href: Route;
  readonly label: string;
}

interface SavedQuestAction {
  readonly kind: "saved";
  readonly message?: string;
  readonly link?: ActionLink;
  readonly undoVersion?: number;
  readonly redoVersion?: number;
}

type QuestActionResult =
  | SavedQuestAction
  | { readonly kind: "problem"; readonly text: string };

// What an action shows the moment the user acts, before the server replies:
// its change to the page, made with useOptimistic setters, and its status.
// The server's reply takes their place, so a refusal undoes the change.
// savedStatus speaks only after the save, when there is no pending status.
// keep makes the change to the component's own state that a save keeps,
// and refused the one a refusal makes, such as opening a form again; each
// shows with the page the server sends back.
// formProblem gives the refusal to the submitting form's alert.
interface Outcome {
  readonly show?: () => void;
  readonly status?: string;
  readonly savedStatus?: string;
  readonly keep?: (result: SavedQuestAction) => void;
  readonly refused?: () => void;
  readonly formProblem?: (problem: string) => void;
}

// The last action's feedback, as the server settled it.
interface Feedback<Request> {
  readonly status?: string | undefined;
  readonly problem?: string | undefined;
  readonly undoVersion?: number | undefined;
  readonly redoVersion?: number | undefined;
  readonly link?: ActionLink | undefined;
  readonly savedRequest?: Request | undefined;
}

interface QuestAction<Request> {
  // Runs the action, showing its outcome at once.
  readonly start: (request: Request, outcome?: Outcome) => void;
  // Runs it the same, and resolves true once the server has saved it.
  readonly run: (request: Request, outcome?: Outcome) => Promise<boolean>;
  readonly busy: boolean;
  readonly undoVersion: number | undefined;
  readonly redoVersion: number | undefined;
  readonly link: ActionLink | undefined;
  readonly status: string | undefined;
  readonly problem: string | undefined;
  readonly savedRequest: Request | undefined;
}

const NO_FEEDBACK = {};

// What start does once the server has answered: nothing more.
function ignoreSaved(): void {
  // The outcome's own callbacks have shown the answer.
}

function settle<Request>(
  request: Request,
  result: QuestActionResult,
  outcome: Outcome,
): Feedback<Request> {
  if (result.kind === "problem") {
    if (outcome.formProblem !== undefined) {
      return NO_FEEDBACK;
    }
    return { problem: result.text };
  }
  return {
    status: result.message ?? outcome.savedStatus ?? outcome.status,
    link: result.link,
    undoVersion: result.undoVersion,
    redoVersion: result.redoVersion,
    savedRequest: request,
  };
}

async function sendAction<Request>(
  action: (request: Request) => Promise<QuestActionResult>,
  request: Request,
  failed: string,
): Promise<QuestActionResult> {
  try {
    return await action(request);
  } catch (error) {
    return { kind: "problem", text: updatingMessage(error) ?? failed };
  }
}

// Runs a quest's Server Action. failed is the problem shown when the
// server doesn't answer.
function useQuestAction<Request>(
  action: (request: Request) => Promise<QuestActionResult>,
  failed: string = LISTS_COPY.saveFailed,
): QuestAction<Request> {
  const [settled, setSettled] = useState<Feedback<Request>>(NO_FEEDBACK);
  const [feedback, showFeedback] = useOptimistic(settled);
  const [busy, setBusy] = useState(false);
  const visitRef = useRef(0);
  useLayoutEffect(() => {
    return (): void => {
      // React Activity preserves state when Next.js hides a route.
      visitRef.current += 1;
      setSettled(NO_FEEDBACK);
    };
  }, []);
  // Runs it, then tells done whether the server saved it.
  const perform = useCallback(
    (
      request: Request,
      outcome: Outcome,
      done: (saved: boolean) => void,
    ): void => {
      setBusy(true);
      const actionVisit = visitRef.current;
      startTransition(async () => {
        showFeedback({ status: outcome.status });
        outcome.show?.();
        const result = await sendAction(action, request, failed);
        // Let a closing dialog restore focus to its now-enabled control.
        const next = settle(request, result, outcome);
        setBusy(false);
        // The result shows with the page the server sent back with it, so
        // a notice never stands where that page's changes will push it.
        startTransition(() => {
          if (actionVisit === visitRef.current) {
            setSettled(next);
          }
          if (result.kind === "saved") {
            outcome.keep?.(result);
          } else {
            outcome.refused?.();
            outcome.formProblem?.(result.text);
          }
        });
        done(result.kind === "saved");
      });
    },
    [action, failed, showFeedback],
  );
  const start = useCallback(
    (request: Request, outcome: Outcome = {}): void => {
      perform(request, outcome, ignoreSaved);
    },
    [perform],
  );
  const run = useCallback(
    (request: Request, outcome: Outcome = {}): Promise<boolean> =>
      new Promise((resolve) => {
        perform(request, outcome, resolve);
      }),
    [perform],
  );
  return {
    start,
    run,
    busy,
    undoVersion: feedback.undoVersion,
    redoVersion: feedback.redoVersion,
    link: feedback.link,
    status: feedback.status,
    problem: feedback.problem,
    savedRequest: feedback.savedRequest,
  };
}

export type { ActionLink, Outcome, QuestActionResult, SavedQuestAction };
export { useQuestAction };
