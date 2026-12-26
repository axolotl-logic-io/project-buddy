"use client";

import { useTranslations } from "next-intl";
import { type JSX, useRef, useState } from "react";
import { Button } from "@/client/base/button.tsx";
import { EmptyText } from "@/client/base/form-message.tsx";
import { Icon } from "@/client/base/icon.tsx";
import { ReorderableList } from "@/client/base/reorderable-list.tsx";
import { Stack } from "@/client/base/stack.tsx";
import { TextLink } from "@/client/base/typography.tsx";
import { changeStatus } from "@/client/features/passages/change-status.ts";
import type { TaskDialogChoice } from "@/client/features/passages/passage-view.ts";
import { TaskDialogs } from "@/client/features/passages/task-dialogs.tsx";
import type { Refuse } from "@/client/features/passages/task-draft.ts";
import { TaskRow } from "@/client/features/passages/task-row.tsx";
import { useKeptFocus } from "@/client/features/passages/use-kept-focus.ts";
import {
  type PassageChangeAction,
  runIn,
} from "@/client/features/passages/use-passage-changes.ts";
import type { TaskRuns } from "@/client/features/passages/use-task-runs.ts";
import { useNextFocus } from "@/client/shared/use-next-focus.ts";
import type { InboxTask } from "@/domain/features/inbox/inbox-task.ts";
import type { MoveGrimoire } from "@/domain/features/passages/move-choices.ts";
import type { Task, TaskChange } from "@/domain/features/passages/task.ts";
import { awakeTasks } from "@/rules/features/inbox/inbox.ts";
import { grimoirePath } from "@/shared/features/grimoires/grimoire-path.ts";

const NO_CONTENTS: readonly Task[] = [];

interface InboxDialog {
  readonly task: InboxTask;
  readonly choice: TaskDialogChoice;
}

function InboxRow({
  task,
  busy,
  onSave,
  onOpen,
  onSnooze,
}: {
  readonly task: InboxTask;
  readonly busy: boolean;
  readonly onSave: TaskRuns["run"];
  readonly onOpen: (choice: TaskDialogChoice) => void;
  readonly onSnooze: (task: InboxTask) => void;
}): JSX.Element {
  const t = useTranslations();
  const { text, grimoire, passage } = task;
  function snooze(): void {
    onSnooze(task);
  }
  return (
    <TaskRow
      task={task}
      passage={passage}
      layout="rows"
      match=""
      busy={busy}
      onSave={onSave}
      onOpen={onOpen}
      detail={
        <TextLink
          href={grimoirePath(grimoire.id, passage.id)}
          quiet={true}
          className="pointer-events-auto inline-flex min-h-6 min-w-0 items-center wrap-anywhere"
        >
          {t("home.passageName", {
            grimoire: grimoire.name,
            passage: passage.name,
          })}
        </TextLink>
      }
      action={
        <Button
          variant="icon"
          size="sm"
          data-snooze={true}
          label={t("inbox.snoozeTask", { text })}
          title={t("inbox.snooze")}
          onClick={snooze}
        >
          <Icon name="snooze" size="heading" />
        </Button>
      }
    />
  );
}

function Inbox({
  tasks,
  moveGrimoires,
  changes: { run, busy },
  onCheckOff,
  onSnooze,
  onUnsnoozeAll,
}: {
  readonly tasks: readonly InboxTask[];
  readonly moveGrimoires: readonly MoveGrimoire[];
  readonly changes: Pick<PassageChangeAction, "run" | "busy">;
  readonly onCheckOff: (task: InboxTask) => Promise<boolean>;
  readonly onSnooze: (task: InboxTask) => void;
  readonly onUnsnoozeAll: () => void;
}): JSX.Element {
  const t = useTranslations();
  const awake = awakeTasks(tasks);
  const rootRef = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<InboxDialog | undefined>();
  const focusNext = useNextFocus();
  const keepFocus = useKeptFocus(() => rootRef.current);
  function focusAfter(
    task: InboxTask,
    control: "[data-snooze]" | "input",
  ): void {
    const index = awake.indexOf(task);
    const next = awake[index + 1] ?? awake[index - 1];
    focusNext(() =>
      next === undefined
        ? rootRef.current
        : rootRef.current?.querySelector<HTMLElement>(
            `[data-reorder-item="${next.id}"] ${control}`,
          ),
    );
  }
  function didSave(
    task: InboxTask,
    change: TaskChange,
    refuse?: Refuse,
  ): Promise<boolean> {
    if (change.kind === "check") {
      focusAfter(task, "input");
      return onCheckOff(task);
    }
    keepFocus(change);
    const { grimoire, passage } = task;
    return runIn(grimoire.id, run)(passage.id, change, {
      status: changeStatus(t, change, passage.type),
      formProblem: refuse,
    });
  }
  function snooze(task: InboxTask): void {
    focusAfter(task, "[data-snooze]");
    onSnooze(task);
  }
  function unsnoozeAll(): void {
    focusNext(() => rootRef.current?.querySelector<HTMLElement>("input"));
    onUnsnoozeAll();
  }
  return (
    <div ref={rootRef} tabIndex={-1}>
      {awake.length === 0 ? (
        <Stack gap={2} align="start">
          <EmptyText>{t("inbox.empty")}</EmptyText>
          {tasks.length > 0 && (
            <Button variant="secondary" size="sm" onClick={unsnoozeAll}>
              {t("inbox.unsnoozeAll")}
            </Button>
          )}
        </Stack>
      ) : (
        <ReorderableList
          label={t("home.widgets.inbox.name")}
          className="flex min-w-0 flex-col divide-y divide-line-row"
        >
          {awake.map((task) => (
            <InboxRow
              key={task.id}
              task={task}
              busy={busy}
              onSave={(change: TaskChange, refuse?: Refuse): Promise<boolean> =>
                didSave(task, change, refuse)
              }
              onOpen={(choice: TaskDialogChoice): void => {
                setDialog({ task, choice });
              }}
              onSnooze={snooze}
            />
          ))}
        </ReorderableList>
      )}
      {dialog !== undefined && (
        <TaskDialogs
          dialog={dialog.choice}
          passage={dialog.task.passage}
          contents={NO_CONTENTS}
          grimoireId={dialog.task.grimoire.id}
          moveGrimoires={moveGrimoires}
          changes={{ runOn: runIn(dialog.task.grimoire.id, run), busy }}
          onSave={(change: TaskChange, refuse?: Refuse): Promise<boolean> =>
            didSave(dialog.task, change, refuse)
          }
          fallback={rootRef}
          onClosed={(): void => {
            setDialog(undefined);
          }}
        />
      )}
    </div>
  );
}

export { Inbox };
