"use client";

import Link from "next/link";
import { type JSX, type MouseEvent, useCallback, useId, useState } from "react";
import type { Activity } from "@/shared/contracts/activities.ts";
import { activityMatchesDay } from "@/shared/contracts/activities.ts";
import { ACTIVITIES_COPY as COPY } from "@/shared/presentation/copy/activities.ts";
import { formatQuantity } from "@/shared/presentation/copy/count.ts";
import { buttonAppearance } from "@/shared/presentation/ui/button-appearance.ts";
import { Card } from "@/shared/presentation/ui/card.tsx";
import { Heading, TextLink } from "@/shared/presentation/ui/typography.tsx";

const DAYS_PER_WEEK = 7;
const LAST_DAY_OF_WEEK: number = DAYS_PER_WEEK - 1;
const ISO_DATE_LENGTH = 10;

function dateLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function weekFor(today: string): readonly string[] {
  const date = new Date(`${today}T12:00:00Z`);
  const sunday = new Date(date);
  sunday.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const day = new Date(sunday);
    day.setUTCDate(sunday.getUTCDate() + index);
    return day.toISOString().slice(0, ISO_DATE_LENGTH);
  });
}

function linkedWork(activity: Activity): string {
  const sources: string[] = [];
  if (activity.passageIds.length > 0) {
    sources.push(
      formatQuantity(
        activity.passageIds.length,
        "task passage",
        "task passages",
      ),
    );
  }
  if (activity.taskIds.length > 0) {
    sources.push(formatQuantity(activity.taskIds.length, "task", "tasks"));
  }
  return sources.join(" + ");
}

function ActivitySchedule({
  today,
  activities,
}: {
  readonly today: string;
  readonly activities: readonly Activity[];
}): JSX.Element {
  const week = weekFor(today);
  const scheduledId = useId();
  const [preview, setPreview] = useState("");
  let selected = today;
  if (week.includes(preview)) {
    selected = preview;
  }
  const selectDay = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      setPreview(event.currentTarget.value);
    },
    [],
  );
  const active = activities.filter((activity) =>
    activityMatchesDay(activity, selected),
  );
  const first = activities.find((activity) =>
    activityMatchesDay(activity, today),
  );
  const firstMonthDay = new Date(week[0] ?? today);
  const lastMonthDay = new Date(week[LAST_DAY_OF_WEEK] ?? today);
  let monthLabel = firstMonthDay.toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  if (firstMonthDay.getUTCMonth() !== lastMonthDay.getUTCMonth()) {
    monthLabel = `${firstMonthDay.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}–${lastMonthDay.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}`;
  }
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex justify-end">
        <Link {...buttonAppearance({})} href="/activities/new">
          {COPY.addActivity}
        </Link>
      </div>
      <Card aria-label={COPY.week} className="overflow-hidden p-0">
        <div className="flex items-baseline justify-between gap-3 px-3 py-2 sm:px-4">
          <Heading>
            {COPY.previewWeekRange(
              monthLabel,
              firstMonthDay.getUTCDate(),
              lastMonthDay.getUTCDate(),
            )}
          </Heading>
          <span className="text-muted text-sm">{COPY.previewDay}</span>
        </div>
        <div className="grid grid-cols-7 divide-x divide-line/50 border-line/50 border-y">
          {week.map((day, index) => {
            const scheduled = activities.filter((activity) =>
              activityMatchesDay(activity, day),
            );
            const palette = scheduled[0]?.color;
            return (
              <button
                key={day}
                type="button"
                aria-label={`${dateLabel(day)}, ${formatQuantity(scheduled.length, "activity", "activities")}`}
                aria-pressed={day === selected}
                onClick={selectDay}
                value={day}
                data-activity-palette={palette}
                className="aria-pressed:data-[activity-palette]:text-(color:--activity-ink) flex min-h-target min-w-0 flex-col items-center justify-center gap-1 bg-field px-1 py-2 text-sm hover:bg-surface aria-pressed:bg-primary aria-pressed:text-on-primary aria-pressed:data-[activity-palette]:bg-(--activity-fill)"
              >
                <span className="font-semibold text-xs">
                  {COPY.weekdays[index]?.[1]}
                </span>
                <span className="font-heading font-semibold text-lg">
                  {new Date(`${day}T12:00:00Z`).getUTCDate()}
                </span>
                <span
                  className="flex h-2 max-w-full gap-1 overflow-hidden px-0.5"
                  aria-hidden="true"
                >
                  {scheduled.map((activity) => (
                    <i
                      key={activity.id}
                      className="size-1.5 shrink-0 rounded-full bg-(--activity-fill) outline-1 outline-field"
                      data-activity-palette={activity.color}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <p className="px-3 py-2 text-muted text-sm sm:px-4" role="status">
          <strong className="text-foreground">{dateLabel(selected)}</strong>
          {COPY.separator}
          {active.length === 0 && COPY.emptyActivities}
          {active.map(({ name }) => name).join(COPY.separator)}
        </p>
      </Card>
      <section aria-labelledby={scheduledId}>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <Heading id={scheduledId}>{COPY.scheduled}</Heading>
          <span className="text-muted text-sm">
            {formatQuantity(activities.length, "activity", "activities")}
          </span>
        </div>
        {activities.length === 0 && (
          <Card as="div" className="p-5 text-muted">
            {COPY.noScheduled}
          </Card>
        )}
        {activities.length > 0 && (
          <Card as="div" className="p-0">
            <ul className="divide-y divide-line/50">
              {activities.map((activity) => (
                <li
                  key={activity.id}
                  className="flex items-center justify-between gap-3 border-(--activity-fill) border-s-4 p-3 sm:px-4"
                  data-activity-palette={activity.color}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="wrap-anywhere min-w-0 font-semibold">
                        {activity.name}
                      </h3>
                      {first?.id === activity.id && (
                        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs">
                          {COPY.headerColor}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-muted text-sm">
                      {`${activity.start} ${COPY.dateRange} ${activity.end}${COPY.separator}${activity.days
                        .map((day) => COPY.weekdays[day]?.[1])
                        .join(", ")}`}
                    </p>
                    <p className="text-muted text-sm">{linkedWork(activity)}</p>
                  </div>
                  <TextLink
                    className="px-3 py-2"
                    href={`/activities/${encodeURIComponent(activity.id)}/edit`}
                    aria-label={COPY.editNamed(activity.name)}
                  >
                    {COPY.edit}
                  </TextLink>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
      <div>
        <TextLink className="px-3 py-2 text-sm" href="/">
          {COPY.home}
        </TextLink>
      </div>
    </div>
  );
}

export { ActivitySchedule };
