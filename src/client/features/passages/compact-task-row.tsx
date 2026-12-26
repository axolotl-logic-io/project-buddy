"use client";

import { useTranslations } from "next-intl";
import type { JSX } from "react";
import {
  RepeatBadge,
  TaskTitle,
  TaskToggle,
} from "@/client/features/passages/task-row-parts.tsx";
import type { TaskRuns } from "@/client/features/passages/use-task-runs.ts";
import { CompactTally } from "@/client/features/tallies/tally-card.tsx";
import type { TallyOf } from "@/client/features/tallies/use-tally-cards.ts";
import type { Passage } from "@/domain/features/passages/passage.ts";
import type { Task } from "@/domain/features/passages/task.ts";

function CompactTaskRow({
  task,
  passage,
  showNumber,
  busy,
  card,
  onSave,
  onEdit,
}: {
  readonly task: Task;
  readonly passage: Passage;
  readonly showNumber: boolean;
  readonly busy: boolean;
  readonly card: TallyOf | undefined;
  readonly onSave: TaskRuns["run"];
  readonly onEdit: (opener: HTMLElement) => void;
}): JSX.Element {
  const t = useTranslations();
  const { taskNumber } = task;
  return (
    <li className="flex min-w-0 items-center gap-1.5 border-line-row not-last:border-b">
      {passage.type === "task" && (
        <TaskToggle task={task} busy={busy} compact={true} onSave={onSave} />
      )}
      {showNumber === true && taskNumber !== null && (
        <span className="text-xs text-muted">
          {t("grimoiresPage.taskNumber", { number: taskNumber })}
        </span>
      )}
      <TaskTitle
        task={task}
        passage={passage}
        busy={busy}
        className="flex-1"
        onEdit={onEdit}
      />
      <RepeatBadge task={task} />
      {card !== undefined && <CompactTally {...card} />}
    </li>
  );
}

export { CompactTaskRow };
