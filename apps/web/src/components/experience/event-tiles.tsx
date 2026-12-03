import type { JSX } from "react";
import { Icon } from "@/components/ui/icon.tsx";
import {
  EVENT_KIND_WEIGHTS,
  type Event,
  type EventStanding,
  type Experience,
  eventsByExperience,
} from "@/experience/experience.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";

const EVENTS_HEADING_ID = "events-heading";

type IconName = Parameters<typeof Icon>[0]["name"];

const EVENT_KIND_ICONS: Readonly<Record<Event, IconName>> = {
  adding: "plus",
  "checking-off": "check",
  "completing-quests": "flag",
  writing: "pencil",
  slaying: "sparkle",
};

// One event: its counts and the experience they're worth, or, before its
// first point, what that point would be worth.
function EventTile({
  standing,
}: {
  readonly standing: EventStanding;
}): JSX.Element {
  const { event, counts, experience } = standing;
  let hint: string = EXPERIENCE_COPY.untriedSlaying;
  let className = "event-tile";
  if (counts === 0) {
    className = "event-tile event-tile-untried";
    if (event !== "slaying") {
      hint = EXPERIENCE_COPY.untried(
        EXPERIENCE_COPY.firstSteps[event],
        EVENT_KIND_WEIGHTS[event],
      );
    }
  }
  return (
    <li className={className}>
      <span className="event-icon">
        <Icon name={EVENT_KIND_ICONS[event]} />
      </span>
      <span className="event-name">{EXPERIENCE_COPY.events[event]}</span>{" "}
      <span className="event-count">
        <span className="event-number">{formatCount(counts)}</span>{" "}
        {EXPERIENCE_COPY.eventUnit(counts)}
      </span>{" "}
      {counts === 0 && <span className="event-hint">{hint}</span>}
      {counts > 0 && (
        <span className="event-worth">{EXPERIENCE_COPY.worth(experience)}</span>
      )}
    </li>
  );
}

// The user's events in descending order of experience earned. An untried
// event says what its first point is worth.
export function EventTiles({
  experience,
}: {
  readonly experience: Experience;
}): JSX.Element {
  const standings = eventsByExperience(
    experience.counts,
    experience.slayingExperience,
  );
  return (
    <section aria-labelledby={EVENTS_HEADING_ID} className="flex flex-col">
      <h2 className="section-heading" id={EVENTS_HEADING_ID}>
        {EXPERIENCE_COPY.eventsLabel}
      </h2>
      <ul className="event-tiles">
        {standings.map((standing) => (
          <EventTile key={standing.event} standing={standing} />
        ))}
      </ul>
    </section>
  );
}
