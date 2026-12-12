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
  readonly quest: QuestRef | null;
}): JSX.Element {
  if (quest === null) {
    return <>{ACTIVITY_LOG_COPY.goneQuest}</>;
  }
  return <TextLink href={`/quests/${quest.id}`}>{quest.name}</TextLink>;
}

// A row's event: what happened, what it names in bold, and under it a
// note and its quest. Each link sits in a line of text, which sets the
// size of its target.
interface EventCopy {
  readonly lead?: string;
  readonly named?: ReactNode;
  readonly trail?: ReactNode;
  readonly note?: ReactNode;
  // Null shows a quest that is no longer available. Omission hides the label.
  readonly quest?: QuestRef | null;
}

function EventCell(copy: EventCopy): JSX.Element {
  const { lead, named, trail, note, quest } = copy;
  return (
    <td className="pointer-coarse:[&_[data-text-link]]:wrap-anywhere pointer-coarse:[&_[data-text-link]]:inline-flex pointer-coarse:[&_[data-text-link]]:min-h-(--target-size) pointer-coarse:[&_[data-text-link]]:min-w-(--target-size) pointer-coarse:[&_[data-text-link]]:max-w-full pointer-coarse:[&_[data-text-link]]:items-center">
      <span className="wrap-anywhere">
        {lead}
        <b className="font-semibold">{named}</b>
        {trail}
      </span>
      {(note !== undefined || quest !== undefined) && (
        <p className={LOG_NOTE}>
          {note}
          {note !== undefined && quest !== undefined && (
            <> {ACTIVITY_LOG_COPY.separator} </>
          )}
          {quest !== undefined && <QuestName quest={quest} />}
        </p>
      )}
    </td>
  );
}

function attackCopy(attack: NightlyAttack, tonight: boolean): EventCopy {
  if (attack.kind === "word-shortfall") {
    let lead = ACTIVITY_LOG_COPY.attacked(attack.monster.name);
    if (tonight === true) {
      lead = ACTIVITY_LOG_COPY.shortfallTonight(attack.monster.name);
    }
    return {
      lead,
      named: ACTIVITY_LOG_COPY.wordsShort(attack.goal - attack.words),
      note: ACTIVITY_LOG_COPY.wordsWritten(attack.words, attack.goal),
    };
  }
  let trail: string = ACTIVITY_LOG_COPY.bit;
  if (tonight === true) {
    trail = ACTIVITY_LOG_COPY.bitesTonight;
  }
  return {
    named: attack.monster.name,
    note: ACTIVITY_LOG_COPY.biteNote(-attack.health),
    trail,
  };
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
      <EventRow
        kind="adding"
        when={clockTime(row.at, timeZone)}
        experience={row.experience}
      >
        <EventCell
          lead={ACTIVITY_LOG_COPY.added(row.count)}
          named={row.list ?? ACTIVITY_LOG_COPY.goneList}
          note={note}
          quest={row.quest ?? null}
        />
      </EventRow>
    );
  }
  const { entry } = row;
  const midnight =
    entry.kind === "missing" ||
    entry.kind === "bite" ||
    entry.kind === "word-shortfall";
  let when: string = ACTIVITY_LOG_COPY.midnight;
  if (!(midnight || (entry.kind === "defeated" && entry.midnight))) {
    when = clockTime(entry.at, timeZone);
  }
  return (
    <EventRow
      kind={entry.kind}
      when={when}
      italic={midnight}
      health={entry.health}
      experience={entry.experience}
    >
      <EventCell {...entryCopy(entry)} />
    </EventRow>
  );
}

type LogEntry = Extract<LogRow, { kind: "entry" }>["entry"];
type Hit = Extract<LogEntry, { kind: "word-save" }>["hits"][number];

function withHits(
  text: string,
  hits: readonly Hit[],
  message: (hit: Hit) => string,
): ReactNode {
  return (
    <>
      {text}
      {hits.map((hit) => (
        <span key={hit.quest?.id ?? hit.monster.id}>
          {" "}
          {ACTIVITY_LOG_COPY.separator}{" "}
          <span className="text-health">{message(hit)}</span>
        </span>
      ))}
    </>
  );
}

function wordHit({ monster, damage }: Hit): string {
  let count = ACTIVITY_LOG_COPY.hitPoints(damage);
  if (FIGHTS_COPY.countsWords(monster)) {
    count = formatCount(
      (damage * WORDS_PER_EXPERIENCE) / damageMultipliers(monster).words,
    );
  }
  return ACTIVITY_LOG_COPY.wordHit(monster.name, count);
}

function entryCopy(entry: LogEntry): EventCopy {
  const quest = entry.quest ?? null;
  switch (entry.kind) {
    case "missing":
      return {
        lead: ACTIVITY_LOG_COPY.attacked(entry.monster.name, entry.questFight),
        named: HEALTH_COPY.taskList(entry.tasks),
        note: ACTIVITY_LOG_COPY.missedEach(
          entry.cadence,
          entry.tasks.length,
          entry.monster.missedRecurring,
        ),
        quest,
      };
    case "bite":
    case "word-shortfall":
      return attackCopy(entry, false);
    case "checking-off": {
      let note: string = ACTIVITY_LOG_COPY.onTime;
      if (entry.madeOn !== undefined) {
        note = ACTIVITY_LOG_COPY.madeOn(periodName("daily", entry.madeOn));
      }
      return {
        lead: ACTIVITY_LOG_COPY.checkedOff,
        named: entry.task ?? ACTIVITY_LOG_COPY.goneTask,
        note: withHits(note, entry.hits, ({ monster, quest: location }) =>
          ACTIVITY_LOG_COPY.hit(monster.name, location?.name),
        ),
        quest,
      };
    }
    case "healing":
      return {
        lead: ACTIVITY_LOG_COPY.healedBy,
        named: entry.task ?? ACTIVITY_LOG_COPY.goneTask,
        quest,
      };
    case "word-save":
      return {
        lead: ACTIVITY_LOG_COPY.wordSave,
        named: ACTIVITY_LOG_COPY.words(entry.words),
        note: withHits(entry.title, entry.hits, wordHit),
        quest,
      };
    case "writing":
      return { lead: ACTIVITY_LOG_COPY.wrote, quest };
    case "completing-quests":
      return {
        lead: ACTIVITY_LOG_COPY.completedQuest,
        named: <QuestName quest={quest} />,
      };
    default: {
      const copy = { named: entry.monster.name, note: entry.actor };
      let lead = "";
      let trail: ReactNode = "";
      switch (entry.kind) {
        case "fight-started":
          lead = ACTIVITY_LOG_COPY.fightStarted;
          trail = fightDetail(FIGHTS_COPY.preset(entry.monster));
          break;
        case "slaying":
          lead = ACTIVITY_LOG_COPY.slain;
          trail = fightDetail(FIGHTS_COPY.capacity(entry.monster));
          break;
        case "expired":
          trail = ACTIVITY_LOG_COPY.escaped;
          break;
        case "defeated":
          trail = ACTIVITY_LOG_COPY.defeated;
          break;
        default:
          lead = ACTIVITY_LOG_COPY.fled;
      }
      const detail = { ...copy, lead, trail };
      if (entry.questFight) {
        return { ...detail, quest };
      }
      return detail;
    }
  }
}

function fightDetail(text: string): JSX.Element {
  return (
    <span className="text-muted text-sm">{ACTIVITY_LOG_COPY.preset(text)}</span>
  );
}

// Every event has the same time, description and metric columns.
function EventRow({
  kind,
  when,
  italic = false,
  health = 0,
  experience = 0,
  children,
}: {
  readonly kind: string;
  readonly when: string;
  readonly italic?: boolean;
  readonly health?: number;
  readonly experience?: number;
  readonly children: ReactNode;
}): JSX.Element {
  let timeClass = LOG_TIME;
  if (italic === true) {
    timeClass += " italic";
  }
  let healthChange: ChangeKind = healthKind(health);
  let style: string | undefined;
  if (kind === "at-stake") {
    healthChange = "at-stake";
    style = "[&>td]:bg-stripes-at-stake";
  }
  return (
    <tr className={style} data-kind={kind}>
      <td className={timeClass}>{when}</td>
      {children}
      <Change amount={health} kind={healthChange} />
      <Change amount={experience} kind="experience" />
    </tr>
  );
}

function AtStakeRow({ stake }: { readonly stake: AtStake }): JSX.Element {
  let detail: EventCopy;
  if (stake.kind === "missing") {
    detail = {
      named: HEALTH_COPY.taskList(stake.tasks.map(({ text }) => text)),
      note: ACTIVITY_LOG_COPY.atStakeNote(stake.monster.missedRecurring),
      quest: stake.quest,
      trail: ACTIVITY_LOG_COPY.atStake,
    };
  } else {
    detail = attackCopy(stake, true);
  }
  return (
    <EventRow
      kind="at-stake"
      when={ACTIVITY_LOG_COPY.tonight}
      italic={true}
      health={stake.health}
    >
      <EventCell {...detail} />
    </EventRow>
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

const METRICS = {
  health: {
    icon: "heart",
    color: "text-health",
    label: ACTIVITY_LOG_COPY.healthColumn,
  },
  experience: {
    icon: "sparkle",
    color: "text-experience",
    label: ACTIVITY_LOG_COPY.experienceColumn,
  },
} as const;

function Metric({
  kind,
  amount,
  change,
}: {
  readonly kind: keyof typeof METRICS;
  readonly amount?: number;
  readonly change?: ChangeKind;
}): JSX.Element {
  const { icon, color, label } = METRICS[kind];
  let text = <span className="@max-sm:sr-only">{label}</span>;
  let decorative: true | undefined;
  if (amount !== undefined) {
    decorative = true;
    text = (
      <HealthChange kind={change ?? "none"}>
        {HEALTH_COPY.change(amount)}
      </HealthChange>
    );
  }
  return (
    <span
      aria-hidden={decorative}
      className="inline-flex items-center gap-1 whitespace-nowrap"
      data-kind={kind}
    >
      <Icon className={`size-3.5 ${color}`} line="glyph" name={icon} />
      {text}
    </span>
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
          <Metric kind="health" amount={health} change={healthKind(health)} />
          <Metric
            kind="experience"
            amount={experience}
            change={experienceKind}
          />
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
              <Metric kind="health" />
            </th>
            <th className={LOG_NUMBER} scope="col">
              <Metric kind="experience" />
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
