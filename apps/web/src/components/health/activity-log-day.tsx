import type { JSX, ReactNode } from "react";
import {
  dayOfMonth,
  periodName,
  weekdayOf,
} from "@/components/calendar-days.ts";
import {
  type ChangeKind,
  HealthChange,
} from "@/components/ui/health-change.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { WORDS_PER_EXPERIENCE } from "@/essays/essay-words.ts";
import { damageMultipliers } from "@/fights/monsters.ts";
import { type LogDay, type LogRow, logDayId } from "@/health/activity-log.ts";
import type {
  AtStake,
  NightlyAttack,
  QuestRef,
  Standing,
} from "@/health/health.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";

const MONTH = new Intl.DateTimeFormat("en", {
  month: "long",
  timeZone: "UTC",
});
const WEEKDAY = new Intl.DateTimeFormat("en", {
  weekday: "long",
  timeZone: "UTC",
});

const LOG_NUMBER =
  "w-26 whitespace-nowrap border-line/30 border-s text-end! @max-sm:w-13 @max-sm:px-1.5!";
const LOG_TIME = "w-24 whitespace-nowrap text-muted text-dense @max-sm:hidden";
const LOG_NOTE = "text-muted text-dense";
const LOG_TABLE =
  "w-full border-collapse rounded-box border border-line/55 text-activity-log " +
  "[&_th]:whitespace-nowrap [&_th]:border-line [&_th]:border-b-log-heading [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-start [&_th]:font-semibold [&_th]:text-muted [&_th]:text-dense @max-sm:[&_th]:px-2 " +
  "[&_td]:border-line/20 [&_td]:border-b [&_td]:px-2.5 [&_td]:py-log-cell [&_td]:align-baseline [&_td]:tabular-nums @max-sm:[&_td]:px-2 " +
  "[&_tfoot_td]:border-line [&_tfoot_td]:border-t-3 [&_tfoot_td]:border-b-0 [&_tfoot_td]:border-double [&_tfoot_td]:font-bold";

// A change of health or experience in a column, coloured by its kind, or
// an empty cell when there is none.
function Change({
  amount,
  kind,
}: {
  readonly amount: number;
  readonly kind: ChangeKind;
}): JSX.Element {
  if (amount === 0) {
    return <td className={LOG_NUMBER} />;
  }
  return (
    <td className={LOG_NUMBER}>
      <HealthChange kind={kind}>{HEALTH_COPY.change(amount)}</HealthChange>
    </td>
  );
}

function healthKind(amount: number): "damage" | "healing" | "none" {
  if (amount < 0) {
    return "damage";
  }
  if (amount > 0) {
    return "healing";
  }
  return "none";
}

// A moment's time of day in the user's time zone, as in "07:42 AM".
function clockTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(at);
}

// A row's quest, linked while it is open to the user.
function QuestName({
  quest,
}: {
  readonly quest: QuestRef | undefined;
}): JSX.Element {
  if (quest === undefined) {
    return <>{ACTIVITY_LOG_COPY.goneQuest}</>;
  }
  return <TextLink href={`/quests/${quest.id}`}>{quest.name}</TextLink>;
}

// A row's event: what happened, what it names in bold, and under it a
// note and its quest. Each link sits in a line of text, which sets the
// size of its target.
function EventCell({
  lead,
  named,
  trail = "",
  note,
  quest,
}: {
  readonly lead: string;
  readonly named: ReactNode;
  readonly trail?: ReactNode;
  readonly note: ReactNode;
  readonly quest: QuestRef | undefined | "named";
}): JSX.Element {
  let noteLine: ReactNode = null;
  if (quest === "named" && note !== undefined) {
    noteLine = <p className={LOG_NOTE}>{note}</p>;
  } else if (quest !== "named") {
    noteLine = (
      <p className={LOG_NOTE}>
        {note !== undefined && (
          <>
            {note} {ACTIVITY_LOG_COPY.separator}{" "}
          </>
        )}
        <QuestName quest={quest} />
      </p>
    );
  }
  return (
    <td className="pointer-coarse:[&_[data-text-link]]:wrap-anywhere pointer-coarse:[&_[data-text-link]]:inline-flex pointer-coarse:[&_[data-text-link]]:min-h-(--target-size) pointer-coarse:[&_[data-text-link]]:min-w-(--target-size) pointer-coarse:[&_[data-text-link]]:max-w-full pointer-coarse:[&_[data-text-link]]:items-center">
      <span className="wrap-anywhere">
        {lead}
        <b className="font-semibold">{named}</b>
        {trail}
      </span>
      {noteLine}
    </td>
  );
}

function AttackCell({
  attack,
  tonight = false,
}: {
  readonly attack: NightlyAttack;
  readonly tonight?: boolean;
}): JSX.Element {
  if (attack.kind === "word-shortfall") {
    let lead = ACTIVITY_LOG_COPY.attacked(attack.monster.name);
    if (tonight === true) {
      lead = ACTIVITY_LOG_COPY.shortfallTonight(attack.monster.name);
    }
    return (
      <EventCell
        lead={lead}
        named={ACTIVITY_LOG_COPY.wordsShort(attack.goal - attack.words)}
        note={ACTIVITY_LOG_COPY.wordsWritten(attack.words, attack.goal)}
        quest="named"
      />
    );
  }
  let trail: string = ACTIVITY_LOG_COPY.bit;
  if (tonight === true) {
    trail = ACTIVITY_LOG_COPY.bitesTonight;
  }
  return (
    <EventCell
      lead=""
      named={attack.monster.name}
      note={ACTIVITY_LOG_COPY.biteNote(-attack.health)}
      quest="named"
      trail={trail}
    />
  );
}

function Row({
  row,
  timeZone,
}: {
  readonly row: LogRow;
  readonly timeZone: string;
}): JSX.Element {
  if (row.kind === "circle") {
    return (
      <tr className="[&>td]:bg-experience/6" data-kind="circle">
        <td className={LOG_TIME}>{clockTime(row.at, timeZone)}</td>
        <td colSpan={3}>
          <span className="me-2 inline-flex items-center gap-1.5 font-semibold">
            <Icon
              className="size-3.5 text-experience"
              line="glyph"
              name="sparkle"
            />
            {ACTIVITY_LOG_COPY.reached}
            <b className="font-semibold">
              {ACTIVITY_LOG_COPY.circle(row.circle)}
            </b>
          </span>{" "}
          <span className={LOG_NOTE}>{row.title}</span>
        </td>
      </tr>
    );
  }
  if (row.kind === "added") {
    let note: string | undefined;
    if (row.items.length > 0) {
      note = HEALTH_COPY.taskList(row.items);
    }
    return (
      <tr data-kind="adding">
        <td className={LOG_TIME}>{clockTime(row.at, timeZone)}</td>
        <EventCell
          lead={ACTIVITY_LOG_COPY.added(row.count)}
          named={row.list ?? ACTIVITY_LOG_COPY.goneList}
          note={note}
          quest={row.quest}
        />
        <Change amount={0} kind="none" />
        <Change amount={row.experience} kind="experience" />
      </tr>
    );
  }
  const { entry } = row;
  let cell: JSX.Element;
  let when = clockTime(entry.at, timeZone);
  if (entry.kind === "missing") {
    when = ACTIVITY_LOG_COPY.midnight;
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.attacked(entry.monster.name, entry.questFight)}
        named={HEALTH_COPY.taskList(entry.tasks)}
        note={ACTIVITY_LOG_COPY.missedEach(
          entry.cadence,
          entry.tasks.length,
          entry.monster.missedRecurring,
        )}
        quest={entry.quest}
      />
    );
  } else if (entry.kind === "bite" || entry.kind === "word-shortfall") {
    when = ACTIVITY_LOG_COPY.midnight;
    cell = <AttackCell attack={entry} />;
  } else if (entry.kind === "checking-off") {
    let note: string = ACTIVITY_LOG_COPY.onTime;
    if (entry.madeOn !== undefined) {
      note = ACTIVITY_LOG_COPY.madeOn(periodName("daily", entry.madeOn));
    }
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.checkedOff}
        named={entry.task ?? ACTIVITY_LOG_COPY.goneTask}
        note={
          <>
            {note}
            {entry.hits.map(({ monster, quest }) => (
              <span key={quest?.id ?? monster.id}>
                {" "}
                {ACTIVITY_LOG_COPY.separator}{" "}
                <span className="text-health">
                  {ACTIVITY_LOG_COPY.hit(monster.name, quest?.name)}
                </span>
              </span>
            ))}
          </>
        }
        quest={entry.quest}
      />
    );
  } else if (entry.kind === "healing") {
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.healedBy}
        named={entry.task ?? ACTIVITY_LOG_COPY.goneTask}
        note={undefined}
        quest={entry.quest}
      />
    );
  } else if (entry.kind === "word-save") {
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.wordSave}
        named={ACTIVITY_LOG_COPY.words(entry.words)}
        note={
          <>
            {entry.title}
            {entry.hits.map(({ monster, quest, damage }) => {
              let hit = ACTIVITY_LOG_COPY.hitPoints(damage);
              if (FIGHTS_COPY.countsWords(monster)) {
                hit = formatCount(
                  (damage * WORDS_PER_EXPERIENCE) /
                    damageMultipliers(monster).words,
                );
              }
              return (
                <span key={quest?.id ?? monster.id}>
                  {" "}
                  {ACTIVITY_LOG_COPY.separator}{" "}
                  <span className="text-health">
                    {ACTIVITY_LOG_COPY.wordHit(monster.name, hit)}
                  </span>
                </span>
              );
            })}
          </>
        }
        quest={entry.quest}
      />
    );
  } else if (entry.kind === "writing") {
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.wrote}
        named={undefined}
        note={undefined}
        quest={entry.quest}
      />
    );
  } else if (entry.kind === "completing-quests") {
    cell = (
      <EventCell
        lead={ACTIVITY_LOG_COPY.completedQuest}
        named={<QuestName quest={entry.quest} />}
        note={undefined}
        quest="named"
      />
    );
  } else {
    let lead = "";
    let trail: ReactNode = "";
    switch (entry.kind) {
      case "fight-started":
        lead = ACTIVITY_LOG_COPY.fightStarted;
        trail = (
          <span className="text-muted text-sm">
            {ACTIVITY_LOG_COPY.preset(FIGHTS_COPY.preset(entry.monster))}
          </span>
        );
        break;
      case "expired":
        trail = ACTIVITY_LOG_COPY.escaped;
        break;
      case "slaying":
        lead = ACTIVITY_LOG_COPY.slain;
        trail = (
          <span className="text-muted text-sm">
            {ACTIVITY_LOG_COPY.preset(FIGHTS_COPY.capacity(entry.monster))}
          </span>
        );
        break;
      case "defeated":
        if (entry.midnight) {
          when = ACTIVITY_LOG_COPY.midnight;
        }
        trail = ACTIVITY_LOG_COPY.defeated;
        break;
      default:
        lead = ACTIVITY_LOG_COPY.fled;
        break;
    }
    let quest: QuestRef | undefined | "named" = "named";
    if (entry.questFight) {
      ({ quest } = entry);
    }
    cell = (
      <EventCell
        lead={lead}
        named={entry.monster.name}
        note={entry.actor}
        quest={quest}
        trail={trail}
      />
    );
  }
  let timeClass = LOG_TIME;
  if (
    entry.kind === "missing" ||
    entry.kind === "bite" ||
    entry.kind === "word-shortfall"
  ) {
    timeClass += " italic";
  }
  return (
    <tr data-kind={entry.kind}>
      <td className={timeClass}>{when}</td>
      {cell}
      <Change amount={entry.health} kind={healthKind(entry.health)} />
      <Change amount={entry.experience} kind="experience" />
    </tr>
  );
}

// The damage still at stake tonight, a row for each quest.
function AtStakeRow({ stake }: { readonly stake: AtStake }): JSX.Element {
  if (stake.kind !== "missing") {
    return (
      <tr className="[&>td]:bg-stripes-at-stake" data-kind="at-stake">
        <td className={`${LOG_TIME} italic`}>{ACTIVITY_LOG_COPY.tonight}</td>
        <AttackCell attack={stake} tonight={true} />
        <Change amount={stake.health} kind="at-stake" />
        <Change amount={0} kind="none" />
      </tr>
    );
  }
  return (
    <tr className="[&>td]:bg-stripes-at-stake" data-kind="at-stake">
      <td className={`${LOG_TIME} italic`}>{ACTIVITY_LOG_COPY.tonight}</td>
      <EventCell
        lead=""
        named={HEALTH_COPY.taskList(stake.tasks.map(({ text }) => text))}
        note={ACTIVITY_LOG_COPY.atStakeNote(stake.monster.missedRecurring)}
        quest={stake.quest}
        trail={ACTIVITY_LOG_COPY.atStake}
      />
      <Change amount={stake.health} kind="at-stake" />
      <Change amount={0} kind="none" />
    </tr>
  );
}

// Where the user stood when the day started, or at its end.
function StandingRow({
  kind,
  label,
  standing,
}: {
  readonly kind: "start" | "end";
  readonly label: string;
  readonly standing: Standing;
}): JSX.Element {
  return (
    <tr
      className="data-[kind=start]:[&>td]:bg-field/50 data-[kind=start]:[&>td]:text-muted data-[kind=start]:[&>td]:text-sm"
      data-kind={kind}
    >
      <td className={LOG_TIME} />
      <td>{label}</td>
      <td className={`${LOG_NUMBER} text-health`}>
        {formatCount(standing.health)}
      </td>
      <td className={`${LOG_NUMBER} text-experience`}>
        {formatCount(standing.experience)}
      </td>
    </tr>
  );
}

// One day of the Activity Log: its heading, with the day's change of
// health and experience, over a table that starts with where the user
// stood when the day began, has a row for each of the day's events and
// damage, and ends with where they stood at its end, or now. Today also
// shows the damage at stake at midnight.
function ActivityLogDay({
  day,
  today,
  timeZone,
  atStake,
}: {
  readonly day: LogDay;
  readonly today: LocalDate;
  readonly timeZone: string;
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  const id = logDayId(day.date);
  const isToday = day.date === today;
  const moment = new Date(`${day.date}T00:00:00Z`);
  let name = WEEKDAY.format(moment);
  let date = ACTIVITY_LOG_COPY.date(dayOfMonth(day.date), MONTH.format(moment));
  if (isToday) {
    name = ACTIVITY_LOG_COPY.today;
    date = `${weekdayOf(day.date)} ${date}`;
  }
  const health = day.end.health - day.start.health;
  const experience = day.end.experience - day.start.experience;
  let experienceKind: "experience" | "none" = "none";
  if (experience > 0) {
    experienceKind = "experience";
  }
  let end: string = ACTIVITY_LOG_COPY.endedDay;
  if (isToday) {
    end = ACTIVITY_LOG_COPY.now;
  }
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="@container flex min-w-0 scroll-mt-4 flex-col gap-1"
      id={id}
    >
      <div className="flex flex-wrap items-center gap-x-3">
        <h2
          className="flex items-baseline gap-1.5 font-heading font-semibold text-sm uppercase tracking-wider"
          id={`${id}-heading`}
        >
          <span>{name}</span>
          <span className="font-body font-normal text-muted normal-case tracking-normal before:content-log-date">
            {date}
          </span>
        </h2>
        <span
          aria-hidden="true"
          className="border-t-(length:--rule-width) hidden min-w-4 flex-1 border-line/45 sm:block"
        />
        <p className="ms-auto inline-flex gap-3 text-sm sm:ms-0">
          <span className="sr-only">
            {ACTIVITY_LOG_COPY.dayChange(
              HEALTH_COPY.change(health),
              HEALTH_COPY.change(experience),
            )}
          </span>
          <span
            aria-hidden="true"
            className="inline-flex items-center gap-1 whitespace-nowrap"
            data-kind="health"
          >
            <Icon className="size-3.5 text-health" line="glyph" name="heart" />
            <HealthChange kind={healthKind(health)}>
              {HEALTH_COPY.change(health)}
            </HealthChange>
          </span>
          <span
            aria-hidden="true"
            className="inline-flex items-center gap-1 whitespace-nowrap"
            data-kind="experience"
          >
            <Icon
              className="size-3.5 text-experience"
              line="glyph"
              name="sparkle"
            />
            <HealthChange kind={experienceKind}>
              {HEALTH_COPY.change(experience)}
            </HealthChange>
          </span>
        </p>
      </div>
      <table aria-labelledby={`${id}-heading`} className={LOG_TABLE}>
        <thead>
          <tr>
            <th className={LOG_TIME} scope="col">
              {ACTIVITY_LOG_COPY.timeColumn}
            </th>
            <th scope="col">{ACTIVITY_LOG_COPY.eventColumn}</th>
            <th className={LOG_NUMBER} scope="col">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap"
                data-kind="health"
              >
                <Icon
                  className="size-3.5 text-health"
                  line="glyph"
                  name="heart"
                />
                <span className="@max-sm:sr-only">
                  {ACTIVITY_LOG_COPY.healthColumn}
                </span>
              </span>
            </th>
            <th className={LOG_NUMBER} scope="col">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap"
                data-kind="experience"
              >
                <Icon
                  className="size-3.5 text-experience"
                  line="glyph"
                  name="sparkle"
                />
                <span className="@max-sm:sr-only">
                  {ACTIVITY_LOG_COPY.experienceColumn}
                </span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          <StandingRow
            kind="start"
            label={ACTIVITY_LOG_COPY.startedDay}
            standing={day.start}
          />
          {day.rows.map((row) => (
            <Row key={rowKey(row)} row={row} timeZone={timeZone} />
          ))}
          {isToday &&
            atStake.map((stake) => (
              <AtStakeRow key={stakeKey(stake)} stake={stake} />
            ))}
        </tbody>
        <tfoot>
          <StandingRow kind="end" label={end} standing={day.end} />
        </tfoot>
      </table>
    </section>
  );
}

// A row's key: its moment and what it names, which no two rows share.
function stakeKey(stake: AtStake): string {
  if (stake.kind === "missing") {
    return `${stake.fightId} ${stake.quest.id}`;
  }
  return `${stake.fightId} ${stake.kind}`;
}

function rowKey(row: LogRow): string {
  if (row.kind === "entry") {
    const { entry } = row;
    let named = "";
    if (entry.kind === "missing") {
      named = `${entry.cadence} ${entry.tasks.join("\n")}`;
    } else if (entry.kind === "checking-off") {
      named = entry.task ?? "";
    } else if (
      entry.kind === "writing" ||
      entry.kind === "healing" ||
      entry.kind === "word-save"
    ) {
      named = String(entry.eventId);
    }
    if ("fightId" in entry) {
      named = `${entry.fightId} ${named}`;
    }
    return `${entry.kind} ${entry.at.getTime()} ${entry.quest?.id ?? ""} ${named}`;
  }
  if (row.kind === "circle") {
    return `circle ${row.circle}`;
  }
  return `added ${row.at.getTime()} ${row.quest?.id ?? ""} ${row.list ?? ""}`;
}

export { ActivityLogDay };
