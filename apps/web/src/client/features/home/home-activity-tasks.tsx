"use client";

import Link from "next/link";
import { type JSX, useCallback, useId, useOptimistic } from "react";
import { usePassageChangeAction } from "@/client/features/passages/passage-changes.ts";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import type {
  ActivityTask,
  TodayActivity,
} from "@/shared/contracts/activities.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { ACTIVITIES_COPY } from "@/shared/presentation/copy/activities.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import {
  dayOfMonth,
  longMonthOf,
  longWeekdayOf,
} from "@/shared/presentation/dates/calendar-days.ts";
import { grimoirePath } from "@/shared/presentation/grimoires/grimoire-path.ts";
import { TaskCheck } from "@/shared/presentation/ui/task-check.tsx";

function withCheck(
  activities: readonly TodayActivity[],
  change: { readonly id: string; readonly checkedOff: boolean },
): readonly TodayActivity[] {
  return activities.map((activity) => ({
    ...activity,
    tasks: activity.tasks.map((task) => {
      if (task.id !== change.id) {
        return task;
      }
      return { ...task, checkedOff: change.checkedOff };
    }),
  }));
}

function ActivityTaskRow({
  task,
  busy,
  toggle,
}: {
  readonly task: ActivityTask;
  readonly busy: boolean;
  readonly toggle: (task: ActivityTask) => void;
}): JSX.Element {
  const checkId = useId();
  const change = useCallback((): void => {
    toggle(task);
  }, [task, toggle]);
  let label: string = HOME_COPY.checkActivityTask(task.text);
  if (task.checkedOff) {
    label = HOME_COPY.uncheckActivityTask(task.text);
  }
  return (
    <li className="grid min-w-0 grid-cols-row-leading items-center gap-x-1.5 border-line/40 border-t py-1">
      <div className="row-span-2">
        <TaskCheck
          checked={task.checkedOff}
          disabled={busy}
          id={checkId}
          label={label}
          onChange={change}
        />
      </div>
      <label
        className="wrap-anywhere min-w-0 self-end data-[completed=true]:text-muted data-[completed=true]:line-through"
        data-completed={task.checkedOff || undefined}
        htmlFor={checkId}
      >
        {task.text}
      </label>
      <span className="wrap-anywhere col-start-2 min-w-0 self-start text-muted text-xs">
        <Link
          className="inline-block min-h-6 rounded-control underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
          href={grimoirePath(task.questId, task.listId)}
        >
          {task.grimoire}
          <span aria-hidden="true">{` ${SITE_COPY.breadcrumbSeparator} `}</span>
          {task.passage}
        </Link>
      </span>
    </li>
  );
}

function HomeActivityTasks({
  activities,
  date,
}: {
  readonly activities: readonly TodayActivity[];
  readonly date: string;
}): JSX.Element {
  const [shown, showCheck] = useOptimistic(activities, withCheck);
  const { run, busy } = usePassageChangeAction();
  const withTasks = shown.filter((activity) => activity.tasks.length > 0);
  const tasks = shown.flatMap(({ tasks: activityTasks }) => activityTasks);
  const checked = tasks.filter(({ checkedOff }) => checkedOff).length;
  const toggle = useCallback(
    (task: ActivityTask): void => {
      const id = SPELL_ID.safeParse(task.id).data;
      const listId = PASSAGE_ID.safeParse(task.listId).data;
      if (id === undefined || listId === undefined) {
        return;
      }
      reportAsyncEventFailure(
        run(
          {
            questId: task.questId,
            listId,
            change: { kind: "check", id, checkedOff: !task.checkedOff },
          },
          {
            show: (): void => {
              showCheck({ id: task.id, checkedOff: !task.checkedOff });
            },
          },
        ),
      );
    },
    [run, showCheck],
  );

  let taskContent: JSX.Element;
  if (shown.length === 0) {
    taskContent = (
      <p className="py-2 ps-3 text-muted italic">{HOME_COPY.noActivities}</p>
    );
  } else if (withTasks.length === 0) {
    taskContent = (
      <p className="py-2 ps-3 text-muted italic">{HOME_COPY.noActivityTasks}</p>
    );
  } else {
    taskContent = (
      <ul className="grid @lg:grid-cols-2 items-start gap-3">
        {withTasks.map((activity) => (
          <li
            className="min-w-0 rounded-box border border-line/50 border-t-(--activity-fill) border-t-4"
            data-activity-palette={activity.color}
            key={activity.id}
          >
            <h4 className="wrap-anywhere px-3 py-2 font-semibold">
              {activity.name}
            </h4>
            <ul className="flex flex-col">
              {activity.tasks.map((task) => (
                <ActivityTaskRow
                  busy={busy}
                  key={task.id}
                  task={task}
                  toggle={toggle}
                />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <time className="text-muted text-sm" dateTime={date}>
          {HOME_COPY.activityDate(
            longWeekdayOf(date),
            longMonthOf(date),
            dayOfMonth(date),
          )}
        </time>
        <p className="text-muted text-sm" aria-live="polite">
          {HOME_COPY.checkedOffCount(checked, tasks.length)}
        </p>
        <Link
          className="inline-flex min-h-target items-center rounded-control underline underline-offset-4 hover:text-primary"
          href="/activities"
        >
          {ACTIVITIES_COPY.title}
        </Link>
      </div>
      {taskContent}
    </div>
  );
}

export { HomeActivityTasks };
