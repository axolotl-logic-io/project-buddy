"use client";

import {
  type JSX,
  type ReactNode,
  use,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { changeQuestStatusAction } from "@/app/(stream)/(site)/(workspace)/quests/status-actions.ts";
import { StatusFeedbackContext } from "@/components/quest-status-feedback-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { FormStatus } from "@/components/ui/form-message.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { StatusActionState, StatusChange } from "@/quests/quest-status.ts";
import type { Quest } from "@/quests/store.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";

const IDLE: StatusActionState = { kind: "idle" };

async function changeWithFeedback(
  publish: ((state: StatusActionState) => void) | undefined,
  offerUndo: boolean,
  state: StatusActionState,
  form: FormData,
): Promise<StatusActionState> {
  const result = await withUpdateFeedback<StatusActionState>(
    () => changeQuestStatusAction(state, form),
    (message) => ({ kind: "invalid", message }),
  );
  if (publish !== undefined) {
    let feedback = result;
    if (!offerUndo) {
      feedback = { ...result, change: undefined };
    }
    publish(feedback);
  }
  return result;
}

function QuestStatusFeedback({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const [state, setState] = useState<StatusActionState>(IDLE);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.kind !== "idle") {
      resultRef.current?.focus();
    }
  }, [state]);
  let icon: "check" | "alert" = "check";
  if (state.kind === "invalid") {
    icon = "alert";
  }
  return (
    <StatusFeedbackContext value={setState}>
      {children}
      <FormStatus
        icon={icon}
        tabIndex={-1}
        ref={resultRef}
        actions={
          state.change !== undefined && (
            <UndoStatusChange
              key={`${state.change.questId}-${state.change.revision}`}
              change={state.change}
            />
          )
        }
      >
        {state.message}
      </FormStatus>
    </StatusFeedbackContext>
  );
}

function FormUndoControl({
  change,
}: {
  readonly change: StatusChange;
}): JSX.Element | null {
  const publish = use(StatusFeedbackContext);
  const [state, action, pending] = useActionState(
    changeWithFeedback.bind(null, publish, false),
    IDLE,
  );
  if (state.kind === "saved") {
    return null;
  }
  return (
    <form action={action}>
      <input type="hidden" name="questId" value={change.questId} />
      <input type="hidden" name="fromStatus" value={change.toStatus} />
      <input type="hidden" name="toStatus" value={change.fromStatus} />
      <input type="hidden" name="revision" value={change.revision} />
      <Button
        type="submit"
        variant="secondary"
        aria-busy={pending}
        disabled={pending}
      >
        {QUEST_STATUS_COPY.undo}
      </Button>
    </form>
  );
}

function FormStatusControls({
  quest,
}: {
  readonly quest: Pick<Quest, "id" | "status" | "statusRevision">;
}): JSX.Element {
  const publish = use(StatusFeedbackContext);
  const [, action, pending] = useActionState(
    changeWithFeedback.bind(null, publish, true),
    IDLE,
  );
  return (
    <form action={action} className="flex flex-wrap gap-3">
      <input type="hidden" name="questId" value={quest.id} />
      <input type="hidden" name="fromStatus" value={quest.status} />
      <input type="hidden" name="revision" value={quest.statusRevision} />
      {quest.status === "active" && (
        <>
          <Button
            type="submit"
            name="toStatus"
            value="completed"
            aria-busy={pending}
            disabled={pending}
          >
            {QUEST_STATUS_COPY.complete}
          </Button>
          <Button
            type="submit"
            name="toStatus"
            value="abandoned"
            variant="secondary"
            aria-busy={pending}
            disabled={pending}
          >
            {QUEST_STATUS_COPY.abandon}
          </Button>
        </>
      )}
      {quest.status !== "active" && (
        <Button
          type="submit"
          name="toStatus"
          value="active"
          variant="secondary"
          aria-busy={pending}
          disabled={pending}
        >
          {QUEST_STATUS_COPY.restore}
        </Button>
      )}
    </form>
  );
}

function QuestStatusControls(
  props: Parameters<typeof FormStatusControls>[0],
): JSX.Element {
  const publish = use(StatusFeedbackContext);
  if (publish === undefined) {
    return (
      <QuestStatusFeedback>
        <FormStatusControls {...props} />
      </QuestStatusFeedback>
    );
  }
  return <FormStatusControls {...props} />;
}

function UndoStatusChange(
  props: Parameters<typeof FormUndoControl>[0],
): JSX.Element {
  const publish = use(StatusFeedbackContext);
  if (publish === undefined) {
    return (
      <QuestStatusFeedback>
        <FormUndoControl {...props} />
      </QuestStatusFeedback>
    );
  }
  return <FormUndoControl {...props} />;
}

export { QuestStatusControls, QuestStatusFeedback };
