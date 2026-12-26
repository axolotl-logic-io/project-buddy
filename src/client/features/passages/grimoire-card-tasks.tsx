"use client";

import { useTranslations } from "next-intl";
import { type JSX, useRef, useState } from "react";
import { Button } from "@/client/base/button.tsx";
import { mergeClasses } from "@/client/base/merge-classes.ts";
import { Heading } from "@/client/base/typography.tsx";
import { CompactTaskRow } from "@/client/features/passages/compact-task-row.tsx";
import { shownTasks } from "@/client/features/passages/passage-filters.ts";
import type {
  PassageData,
  PassageDialog,
} from "@/client/features/passages/passage-view.ts";
import { returnFocus } from "@/client/features/passages/return-focus.ts";
import { TaskDialog } from "@/client/features/passages/task-dialog.tsx";
import { usePassageChanges } from "@/client/features/passages/use-passage-changes.ts";
import { useTaskRuns } from "@/client/features/passages/use-task-runs.ts";
import { useTallyCards } from "@/client/features/tallies/use-tally-cards.ts";
import { itemWords } from "@/client/shared/features/passages/item-words.ts";

function GrimoireCardTasks({
  grimoireId,
  passage,
  contents,
  tallies,
  label,
  heading = false,
  className,
}: Omit<PassageData, "moveGrimoires"> & {
  readonly label: string;
  readonly heading?: boolean;
  readonly className?: string;
}): JSX.Element {
  const t = useTranslations();
  const sectionRef = useRef<HTMLElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<PassageDialog | undefined>();
  const { runOn, busy } = usePassageChanges(grimoireId);
  const tallyCardOf = useTallyCards(grimoireId, tallies, busy);
  const { tasks, run } = useTaskRuns({
    passage,
    contents,
    runOn,
    isCard: true,
    sectionRef,
    fallback: addRef,
  });
  const shown = shownTasks(passage, tasks);
  return (
    <>
      <section
        ref={sectionRef}
        tabIndex={-1}
        aria-label={label}
        className={mergeClasses("min-w-0 px-3 pt-1 pb-2", className)}
      >
        {heading === true && (
          <Heading
            as="h4"
            className="grimoire-card-passage-heading"
            size="group"
          >
            {passage.name}
            {passage.type === "task" && (
              <>
                {t("grimoiresPage.separator")}
                {t(`${itemWords(passage.type)}.passageSize`, {
                  count: shown.length,
                })}
              </>
            )}
          </Heading>
        )}
        <ul className="min-w-0" aria-label={passage.name}>
          {shown.map((task) => (
            <CompactTaskRow
              key={task.id}
              task={task}
              passage={passage}
              showNumber={!heading}
              busy={busy}
              card={tallyCardOf(task)}
              onSave={run}
              onEdit={(opener: HTMLElement): void => {
                setDialog({ kind: "edit", task, opener });
              }}
            />
          ))}
        </ul>
        <div className="border-t border-line-row first:border-t-0">
          <Button
            ref={addRef}
            variant="link"
            icon="plus"
            size="sm"
            aria-haspopup="dialog"
            onClick={(): void => {
              setDialog({ kind: "add" });
            }}
          >
            {t("grimoiresPage.addTo", { name: passage.name })}
          </Button>
        </div>
      </section>
      {dialog !== undefined && (
        <TaskDialog
          task={dialog.task}
          passage={passage}
          contents={contents}
          onSave={runOn}
          finalFocus={(): false => {
            returnFocus(dialog.opener, addRef);
            return false;
          }}
          onClosed={(): void => {
            setDialog(undefined);
          }}
        />
      )}
    </>
  );
}

export { GrimoireCardTasks };
