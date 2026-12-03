import Link from "next/link";
import type { JSX } from "react";
import { CircleProgress } from "@/components/experience/experience-card.tsx";
import { EXPERIENCE_ID } from "@/components/experience/experience-id.ts";
import { Icon } from "@/components/ui/icon.tsx";
import type { Experience } from "@/experience/experience.ts";
import { logDayId } from "@/health/activity-log.ts";
import { MAX_HEALTH, type TodayTotals } from "@/health/health.ts";
import { addDays, type LocalDate } from "@/streaks/streaks.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";

// The user's health and experience as two bars, each with its name before
// it and its value after, then their circle's title, the experience the
// next circle needs and a link to Profile. Every part keeps its size as
// the values change, so nothing around it moves.
function Vitals({
  health,
  experience,
}: {
  readonly health: number;
  readonly experience: Experience;
}): JSX.Element {
  const { circle, title, nextCircleStart } = experience;
  return (
    <>
      <div className="vitals">
        <span className="vital-label" data-kind="health">
          <Icon className="text-(--health-ink)" name="heart" />
          {HEALTH_COPY.health}
        </span>
        <meter
          aria-label={HEALTH_COPY.health}
          className="health-bar"
          max={MAX_HEALTH}
          min={0}
          value={health}
        />
        <span className="vital-value">
          <strong>{formatCount(health)}</strong>{" "}
          <span className="text-muted">{HEALTH_COPY.outOf}</span>
        </span>
        <span className="vital-label" data-kind="experience">
          <Icon className="text-accent" name="sparkle" />
          {HEALTH_COPY.circle(circle)}
        </span>
        <CircleProgress experience={experience} />
        <span className="vital-value">
          <strong>{formatCount(experience.experience)}</strong>{" "}
          <span className="text-muted">{HEALTH_COPY.experienceUnit}</span>
        </span>
      </div>
      <p className="text-muted text-sm">
        {HEALTH_COPY.standing(
          title,
          nextCircleStart - experience.experience,
          circle + 1,
        )}{" "}
        <Link className="text-link" href={`/profile#${EXPERIENCE_ID}`}>
          {HEALTH_COPY.profileLink}
        </Link>
      </p>
    </>
  );
}

// One of the Today card's lines: the change, then what caused it, cut off
// at one line, opening its day in the Activity Log.
function TodayLine({
  href,
  amount,
  kind,
  text,
  tasks,
}: {
  readonly href: `/activity-log#${string}`;
  readonly amount: number;
  readonly kind: "damage" | "healing";
  readonly text: string;
  readonly tasks: readonly string[];
}): JSX.Element {
  let shown = 0;
  let changeKind: "damage" | "healing" | "none" = "none";
  if (amount > 0) {
    changeKind = kind;
    shown = amount;
    if (kind === "damage") {
      shown = -amount;
    }
  }
  return (
    <li>
      <Link className="today-line" href={href}>
        <span className="health-change" data-kind={changeKind}>
          {HEALTH_COPY.change(shown)}
        </span>
        <span className="today-line-text">
          {text}
          {tasks.length > 0 && <b>{HEALTH_COPY.taskList(tasks)}</b>}
        </span>
        <Icon name="chevron-right" />
      </Link>
    </li>
  );
}

// Home's Today card: the damage the tasks missed at last midnight did and
// the healing today's check-offs gave, a line each, which open the days
// they belong to in the Activity Log.
function TodayCard({
  today,
  totals,
}: {
  readonly today: LocalDate;
  readonly totals: TodayTotals;
}): JSX.Element {
  const { damage, healing } = totals;
  return (
    <div className="today-card">
      <p className="today-card-head">
        <span>{HEALTH_COPY.todayHeading}</span>
        <Link
          className="inline-flex min-h-6 items-center text-link"
          href="/activity-log"
        >
          {HEALTH_COPY.logLink}
        </Link>
      </p>
      <ul aria-label={HEALTH_COPY.todayLabel} className="today-lines">
        <TodayLine
          amount={damage.amount}
          href={`/activity-log#${logDayId(addDays(today, -1))}`}
          kind="damage"
          tasks={damage.tasks}
          text={HEALTH_COPY.damage(damage.amount, damage.monsters)}
        />
        <TodayLine
          amount={healing.amount}
          href={`/activity-log#${logDayId(today)}`}
          kind="healing"
          tasks={healing.tasks}
          text={HEALTH_COPY.healing(healing.amount)}
        />
      </ul>
    </div>
  );
}

export { TodayCard, Vitals };
