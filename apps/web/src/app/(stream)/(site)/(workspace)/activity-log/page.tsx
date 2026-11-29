import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { ActivityLogDay } from "@/components/health/activity-log-day.tsx";
import { Vitals } from "@/components/health/vitals.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { readExperience } from "@/experience/experience-store.ts";
import { LOG_FILTER, type LogFilter, logPage } from "@/health/activity-log.ts";
import { readActivityNow } from "@/health/health-store.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";

const metadata: Metadata = { title: ACTIVITY_LOG_COPY.title };

const DATE = z.iso.date();

// The one value of a search parameter, or "" without one.
function single(value: string | string[] | undefined): string {
  if (typeof value === "string") {
    return value;
  }
  return value?.[0] ?? "";
}

// The log's address for a filter and the date its page reads before.
function logHref(
  filter: LogFilter,
  before: string | undefined,
): "/activity-log" | `/activity-log?${string}` {
  const query = new URLSearchParams();
  if (filter !== "everything") {
    query.set("show", filter);
  }
  if (before !== undefined) {
    query.set("before", before);
  }
  if (query.size === 0) {
    return "/activity-log";
  }
  return `/activity-log?${query.toString()}`;
}

// The Activity Log, under Home: the user's health and experience as two
// bars, then a table for each day, newest first, of their events and the
// damage missed tasks did. ?show= narrows it to health or experience, and
// ?before= reads the seven days before a date.
async function ActivityLogPage({
  searchParams,
}: PageProps<"/activity-log">): Promise<JSX.Element> {
  const [user, { show, before }] = await Promise.all([
    requireUser(),
    searchParams,
  ]);
  const filter = LOG_FILTER.safeParse(single(show)).data ?? "everything";
  const from = DATE.safeParse(single(before)).data;
  const [experience, activity] = await Promise.all([
    readExperience(user.id),
    readActivityNow(user.id),
  ]);
  const page = logPage(activity, filter, from);
  return (
    <div className="workspace-content flex flex-col gap-6">
      <p className="workspace-intro">{ACTIVITY_LOG_COPY.intro}</p>
      <section aria-label={HEALTH_COPY.heading} className="home-vitals">
        <Vitals experience={experience} health={activity.health} />
        <p className="text-muted text-sm">{ACTIVITY_LOG_COPY.rules}</p>
      </section>
      <nav aria-label={ACTIVITY_LOG_COPY.filterLabel} className="log-filters">
        {LOG_FILTER.options.map((choice) => {
          let current: "page" | undefined;
          if (choice === filter) {
            current = "page";
          }
          return (
            <Link
              aria-current={current}
              className="log-filter"
              href={logHref(choice, undefined)}
              key={choice}
            >
              {ACTIVITY_LOG_COPY.filters[choice]}
            </Link>
          );
        })}
      </nav>
      {page.days.map((day) => (
        <ActivityLogDay
          atStake={activity.atStake}
          day={day}
          key={day.date}
          timeZone={activity.timeZone}
          today={activity.today}
        />
      ))}
      {(from !== undefined || page.earlier !== undefined) && (
        <nav aria-label={ACTIVITY_LOG_COPY.pages} className="log-pages">
          {from !== undefined && (
            <Link className="text-link" href={logHref(filter, undefined)}>
              {ACTIVITY_LOG_COPY.latest}
            </Link>
          )}
          {page.earlier !== undefined && (
            <Link
              className="icon-line ms-auto text-link"
              href={logHref(filter, page.earlier)}
            >
              {ACTIVITY_LOG_COPY.earlier}
              <Icon name="chevron-right" />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

export { metadata };
export default ActivityLogPage;
