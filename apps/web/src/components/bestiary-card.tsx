import Link from "next/link";
import type { JSX } from "react";
import { MonsterDetails, UnlockCircle } from "@/components/monster-details.tsx";
import type {
  Bestiary,
  BestiaryRecord,
  BestiaryRow,
} from "@/fights/bestiary.ts";
import { HOME_PATH } from "@/routes.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";

const SLAYING_DATE = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function LatestSlaying({
  slayings: { date, quest, questName },
}: {
  readonly slayings: BestiaryRecord;
}): JSX.Element {
  let place: JSX.Element | string = questName ?? HOME_COPY.heading;
  if (quest !== undefined) {
    place = (
      <Link className="text-link" href={`/quests/${quest.id}`}>
        {quest.name}
      </Link>
    );
  }
  return (
    <p className="bestiary-latest">
      {PROFILE_COPY.latestSlaying}
      <time dateTime={date}>{SLAYING_DATE.format(new Date(date))}</time>
      {PROFILE_COPY.slayingPlace}
      {place}
    </p>
  );
}

function MonsterRow({
  row: { locked, monster, slayings },
}: {
  readonly row: BestiaryRow;
}): JSX.Element {
  return (
    <li className="fight-roster-row bestiary-row" data-locked={locked}>
      <MonsterDetails monster={monster} />
      <div className="bestiary-result">
        <p className="font-heading font-semibold">
          {PROFILE_COPY.slain(slayings?.count ?? 0)}
        </p>
        {slayings !== undefined && <LatestSlaying slayings={slayings} />}
        {slayings === undefined && locked && (
          <UnlockCircle circle={monster.circle} />
        )}
      </div>
    </li>
  );
}

function BestiaryCard({
  bestiary: { total, rows },
}: {
  readonly bestiary: Bestiary;
}): JSX.Element {
  return (
    <section aria-label={PROFILE_COPY.bestiary} className="bestiary-card">
      <h2 className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-bold font-heading text-section-heading">
        <span>{PROFILE_COPY.bestiary}</span>
        <span className="text-sm tabular-nums">
          {PROFILE_COPY.monstersSlain(total)}
        </span>
      </h2>
      {total === 0 && (
        <p>
          {PROFILE_COPY.startFightOn}{" "}
          <Link className="text-link" href={HOME_PATH}>
            {HOME_COPY.heading}
          </Link>{" "}
          {PROFILE_COPY.chooseFight(FIGHTS_COPY.choose)}
        </p>
      )}
      <ul>
        {rows.map((row) => (
          <MonsterRow key={row.monster.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

export { BestiaryCard };
