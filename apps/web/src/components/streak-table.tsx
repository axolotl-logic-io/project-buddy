"use client";

import {
  type ComponentProps,
  type JSX,
  type ReactNode,
  useCallback,
  useId,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { periodName } from "@/components/calendar-days.ts";
import { PeriodHeading } from "@/components/date-heading.tsx";
import { HomeAdd } from "@/components/home-add.tsx";
import { editorFor, useListChangeAction } from "@/components/list-changes.ts";
import { SectionRule } from "@/components/section-rule.tsx";
import { STREAKS_ID } from "@/components/streaks-id.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { CheckSquare } from "@/components/ui/check-square.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { Heading, TextLink } from "@/components/ui/typography.tsx";
import { useBrowserToday } from "@/components/use-browser-today.ts";
import { useSettling } from "@/components/use-hydrated.ts";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { QuestId } from "@/ids.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import { markTaskPeriodAction } from "@/streaks/streak-actions.ts";
import type {
  StreakTaskList,
  StreakTaskLists,
} from "@/streaks/streak-add-store.ts";
import type { StreakQuest } from "@/streaks/streak-store.ts";
import {
  CADENCES,
  type Cadence,
  type DayMark,
  type LocalDate,
  type MarkChange,
  markRows,
  periodOf,
  STREAK_TABLE_PERIODS,
  sharedPeriods,
  streakChains,
  withMark,
} from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const TASK_EDITOR = editorFor("task");

type AddTask = (
  cadence: Cadence | undefined,
  list: StreakTaskList,
  text: string,
  section: Cadence,
) => Promise<boolean>;

// The marks a square can be checked or unchecked on: every period up to the
// quest's current one, before the task was added too.
const CHECKABLE: ReadonlySet<DayMark> = new Set([
  "done",
  "missed",
  "pending",
  "unadded",
]);
const STREAK_MARK_STYLE: Record<
  DayMark,
  ComponentProps<typeof CheckSquare>["mark"]
> = {
  done: "checked",
  missed: "unchecked",
  pending: "pending",
  unadded: "unadded",
  untracked: "untracked",
};

// One task's mark in one period in one quest, checked or unchecked.
interface Mark extends MarkChange {
  readonly questId: QuestId;
}

function marked(
  quests: readonly StreakQuest[],
  change: Mark,
): readonly StreakQuest[] {
  return quests.map((each) => {
    if (each.quest.id !== change.questId) {
      return each;
    }
    return { ...each, ...withMark(each.history, each.tasks, change) };
  });
}

// One task's square in one period, named by its first date. A period up
// to the quest's current one, before the task was added too, is a button
// that checks it, or unchecks it, there and then; a later period only
// shows its mark.
function Square({
  questId,
  number,
  text,
  cadence,
  date,
  mark,
  current,
  onMark,
}: {
  readonly questId: QuestId;
  readonly number: number;
  readonly text: string;
  readonly cadence: Cadence;
  readonly date: LocalDate;
  readonly mark: DayMark;
  readonly current: boolean;
  readonly onMark: (change: Mark) => void;
}): JSX.Element {
  const done = mark === "done";
  const toggle = useCallback((): void => {
    onMark({ questId, number, date, done: !done });
  }, [onMark, questId, number, date, done]);
  const period = periodName(cadence, date);
  let square = (
    <CheckSquare mark={STREAK_MARK_STYLE[mark]}>
      <span className="sr-only">{HOME_COPY.period(period, mark)}</span>
    </CheckSquare>
  );
  if (CHECKABLE.has(mark)) {
    square = (
      <button
        aria-label={HOME_COPY.square(text, period)}
        aria-pressed={done}
        className="group/streak grid min-h-(--target-size) w-full cursor-pointer place-items-center focus-visible:outline-2 focus-visible:outline-focus focus-visible:-outline-offset-(--focus-offset)"
        onClick={toggle}
        type="button"
      >
        <CheckSquare
          className="group-hover/streak:border-primary"
          mark={STREAK_MARK_STYLE[mark]}
        >
          {done && <Icon name="check" />}
        </CheckSquare>
      </button>
    );
  }
  return (
    <td
      className="@max-streak-table:row-start-2 grid place-items-center self-stretch data-[current=true]:bg-period-current"
      data-current={current}
    >
      {square}
    </td>
  );
}

const STREAK_ROW =
  "grid grid-cols-streak items-center @max-streak-table:grid-cols-streak-compact";

// One quest's recurring tasks of one cadence under a link to the quest,
// each with its squares and its streak.
function QuestRows({
  entry,
  cadence,
  dates,
  onMark,
}: {
  readonly entry: StreakQuest;
  readonly cadence: Cadence;
  readonly dates: readonly LocalDate[];
  readonly onMark: (change: Mark) => void;
}): JSX.Element {
  const { quest, history, tasks } = entry;
  const chains = streakChains(history, tasks);
  const rows = markRows(history, tasks, dates);
  const current = periodOf(history.today, cadence);
  return (
    <tbody className="flex flex-col">
      <tr
        className={`${STREAK_ROW} in-[thead+tbody]:mt-0 mt-2 border-line border-t in-[thead+tbody]:border-t-0 pt-2`}
      >
        <th
          className="wrap-anywhere col-span-full py-1 text-start font-semibold"
          colSpan={dates.length + 2}
          scope="rowgroup"
        >
          <TextLink href={`/quests/${quest.id}`}>{quest.name}</TextLink>
        </th>
      </tr>
      {rows.map((row) => {
        const streak = chains.get(row.number)?.streak ?? 0;
        return (
          <tr
            className={`${STREAK_ROW} border-line/40 border-t nth-2:border-t-0`}
            key={row.number}
          >
            <th
              className="wrap-anywhere @max-streak-table:col-span-7 @max-streak-table:row-start-1 py-2 @max-streak-table:ps-0 ps-3 @max-streak-table:pt-2 @max-streak-table:pb-0 text-start font-normal"
              scope="row"
            >
              {row.text}
            </th>
            {row.marks.map((mark, index) => {
              const date = dates[index] ?? "";
              return (
                <Square
                  cadence={cadence}
                  current={date === current}
                  date={date}
                  key={date}
                  mark={mark}
                  number={row.number}
                  onMark={onMark}
                  questId={quest.id}
                  text={row.text}
                />
              );
            })}
            <td className="@max-streak-table:col-start-8 @max-streak-table:row-span-2 @max-streak-table:row-start-1 pe-1 text-end tabular-nums">
              <strong>{formatCount(streak)}</strong>
              <span className="sr-only @max-streak-table:not-sr-only @max-streak-table:block @max-streak-table:text-muted @max-streak-table:text-xs">
                {HOME_COPY.streakUnit(streak, cadence)}
              </span>
            </td>
          </tr>
        );
      })}
    </tbody>
  );
}

// The quests' recurring tasks of one cadence over its last seven periods,
// grouped by quest, under the cadence's heading.
function CadenceTable({
  cadence,
  quests,
  today,
  taskLists,
  busy,
  notice,
  problem,
  onAdd,
  onMark,
}: {
  readonly cadence: Cadence;
  readonly quests: readonly StreakQuest[];
  readonly today: string;
  readonly taskLists: StreakTaskLists;
  readonly busy: boolean;
  readonly notice: ReactNode;
  readonly problem: string | undefined;
  readonly onAdd: AddTask;
  readonly onMark: (change: Mark) => void;
}): JSX.Element {
  const headingId = useId();
  const { heading, starts } = CADENCE_COPY.words(cadence);
  const add = useCallback(
    (
      list: StreakTaskList,
      text: string,
      selected: Cadence | undefined,
    ): Promise<boolean> => onAdd(selected, list, text, cadence),
    [cadence, onAdd],
  );
  const dates = sharedPeriods(
    quests.map(({ history }) => history.today),
    cadence,
    STREAK_TABLE_PERIODS,
  );
  return (
    <Card
      aria-labelledby={headingId}
      className="@container flex flex-col gap-1"
    >
      <header className="flex flex-wrap items-baseline gap-x-2">
        <Heading id={headingId}>{heading}</Heading>
        <p className="text-muted text-sm">{starts}</p>
      </header>
      {quests.length === 0 && (
        <p className="py-2 ps-3 text-muted italic">
          {HOME_COPY.noTasks(cadence)}
        </p>
      )}
      {quests.length > 0 && (
        <table aria-labelledby={headingId} className="flex w-full flex-col">
          <thead className="flex flex-col">
            <tr className={STREAK_ROW}>
              <th className="@max-streak-table:sr-only" scope="col">
                <span className="sr-only">{HOME_COPY.taskColumn}</span>
              </th>
              {dates.map((date) => (
                <PeriodHeading
                  cadence={cadence}
                  key={date}
                  start={date}
                  today={today}
                />
              ))}
              <th
                className="self-end py-1 text-end text-muted text-xs"
                scope="col"
              >
                {HOME_COPY.streakColumn}
              </th>
            </tr>
          </thead>
          {quests.map((entry) => (
            <QuestRows
              cadence={cadence}
              dates={dates}
              entry={entry}
              key={entry.quest.id}
              onMark={onMark}
            />
          ))}
        </table>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <HomeAdd
          words={{
            button: HOME_COPY.addTask(cadence),
            field: HOME_COPY.taskField,
          }}
          validate={TASK_EDITOR.validate}
          choices={taskLists.choices}
          defaultList={taskLists.defaults[cadence]}
          defaultCadence={cadence}
          problem={problem}
          busy={busy}
          onAdd={add}
        />
        {notice}
      </div>
    </Card>
  );
}

// Each quest that has recurring tasks of a cadence, with only those tasks.
function questsOf(
  quests: readonly StreakQuest[],
  cadence: Cadence,
): readonly StreakQuest[] {
  return quests.flatMap((entry) => {
    const tasks = entry.tasks.filter((task) => task.cadence === cadence);
    if (tasks.length === 0) {
      return [];
    }
    return [{ ...entry, tasks }];
  });
}

// The streaks of every recurring task across the user's Active quests, in
// a grid for each cadence: Dailies, Weeklies and Monthlies, each in its own
// card with quiet rules between them, each ending with a row that adds a task
// of its cadence to a chosen task list.
// Each grid covers the last seven periods and groups tasks by quest.
// Checking a square in its quest's current period checks off the task.
// In an earlier period, the square adds or takes back that period's
// check-off. On a phone each task's name stands above its squares.
function StreakTable({
  quests,
  taskLists,
}: {
  readonly quests: readonly StreakQuest[];
  readonly taskLists: StreakTaskLists;
}): JSX.Element {
  const [shown, showMark] = useOptimistic(quests, marked);
  const today = useBrowserToday();
  // Today, in the browser's time zone, is known once hydrated.
  const settling = useSettling();
  const { start: startCheck, ...check } = useQuestAction(changeListItemAction);
  const { start: startRecord, ...record } =
    useQuestAction(markTaskPeriodAction);
  const { runOn, historyAction, busy, ...add } = useListChangeAction();
  const [latest, setLatest] = useState<{
    readonly kind: "add" | "check" | "record";
    readonly cadence: Cadence;
  } | null>(null);
  const noticesRef = useRef<HTMLDivElement>(null);
  const onAdd = useCallback(
    (
      cadence: Cadence | undefined,
      { questId, questName, id, name }: StreakTaskList,
      text: string,
      section: Cadence,
    ): Promise<boolean> => {
      setLatest({ kind: "add", cadence: section });
      return runOn(
        { questId, listId: id },
        { kind: "add", text, cadence },
        {
          savedStatus: HOME_COPY.taskAdded(text, questName, name),
        },
      );
    },
    [runOn],
  );
  const reverse = useCallback((): void => {
    noticesRef.current?.focus();
    reportAsyncEventFailure(historyAction?.run());
  }, [historyAction]);
  const onMark = useCallback(
    (change: Mark): void => {
      const entry = quests.find(({ quest }) => quest.id === change.questId);
      const task = entry?.tasks.find(({ number }) => number === change.number);
      if (entry === undefined || task === undefined) {
        return;
      }
      function show(): void {
        showMark(change);
      }
      const checked: ListItemChange = {
        kind: "check",
        id: task.id,
        checkedOff: change.done,
      };
      const status = LISTS_COPY.changed(checked, "task");
      if (
        periodOf(change.date, task.cadence) ===
        periodOf(entry.history.today, task.cadence)
      ) {
        setLatest({ kind: "check", cadence: task.cadence });
        startCheck(
          { questId: change.questId, listId: task.listId, change: checked },
          { status, show },
        );
        return;
      }
      setLatest({ kind: "record", cadence: task.cadence });
      startRecord(
        {
          questId: change.questId,
          localDate: change.date,
          number: change.number,
          done: change.done,
        },
        { savedStatus: status, show },
      );
    },
    [quests, showMark, startCheck, startRecord],
  );

  const feedback = { add, check, record };
  return (
    <div
      className="@container flex flex-col gap-3"
      data-settling={settling}
      id={STREAKS_ID}
    >
      {CADENCES.flatMap((cadence, index) => {
        let kind: keyof typeof feedback | undefined;
        if (latest !== null && latest.cadence === cadence) {
          ({ kind } = latest);
        }
        let notice: (typeof feedback)[keyof typeof feedback] | undefined;
        if (kind !== undefined) {
          notice = feedback[kind];
        }
        let focusRef: typeof noticesRef | undefined;
        if (kind === "add") {
          focusRef = noticesRef;
        }
        const table = (
          <CadenceTable
            busy={busy}
            cadence={cadence}
            key={cadence}
            problem={add.problem}
            notice={
              <NoticeSlot fresh={kind ?? ""}>
                <div ref={focusRef} tabIndex={-1}>
                  <FormStatus
                    actions={
                      kind === "add" &&
                      historyAction !== undefined && (
                        <Button
                          variant="secondary"
                          onClick={reverse}
                          disabled={busy}
                        >
                          {LISTS_COPY[historyAction.kind]}
                        </Button>
                      )
                    }
                  >
                    {notice?.status}
                  </FormStatus>
                  {notice?.problem !== undefined && (
                    <Alert>{notice.problem}</Alert>
                  )}
                </div>
              </NoticeSlot>
            }
            onAdd={onAdd}
            onMark={onMark}
            quests={questsOf(shown, cadence)}
            taskLists={taskLists}
            today={today}
          />
        );
        if (index === 0) {
          return [table];
        }
        return [
          <SectionRule className="my-3" key={`${cadence}-rule`} />,
          table,
        ];
      })}
    </div>
  );
}

export { StreakTable };
