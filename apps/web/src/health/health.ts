// Replays health, fights and the Activity Log from their facts.
// Missed periods and deadlines replay at their original times. A late
// check-off counts inside its period, with healing at the time it was made.
import { WORDS_PER_EXPERIENCE } from "@/essays/essay-words.ts";
import {
  EVENT_KIND_WEIGHTS,
  type EventCounts,
  type Experience,
  experienceOf,
  type RecordedEventKind,
} from "@/experience/experience.ts";
import { type Bestiary, bestiaryOf } from "@/fights/bestiary.ts";
import type {
  Fight,
  FightDeadline,
  Fighter,
  FighterId,
  FighterName,
  FightId,
  FightInProgress,
  FightOutcome,
  MissedPeriods,
  QuestFight,
  QuestRef,
} from "@/fights/fight.ts";
import {
  type DamageKinds,
  damageMultipliers,
  type Monster,
  shortfallDamage,
} from "@/fights/monsters.ts";
import type { QuestId, UserId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import {
  addDays,
  addPeriods,
  type Cadence,
  type LocalDate,
  localDate,
  periodOf,
  startOfDate,
} from "@/streaks/streaks.ts";

const MAX_HEALTH = 100;
const HEALING = 3;

// One of the user's events since their health began. gainedAt is when it
// counts, recordedAt when they did it. A check-off of a recurring task
// carries the cadence it had at the time. timeZone is the quest owner's,
// whose midnights end its periods.
// quest and subject (the task's or list item's text) are undefined once
// they are gone.
interface RecordedEvent {
  readonly id: string;
  readonly event: RecordedEventKind;
  readonly taskKey: string;
  readonly checkOffQuestId?: QuestId | undefined;
  readonly source?: string;
  readonly questId?: QuestId | undefined;
  readonly cadence: Cadence | undefined;
  readonly gainedAt: Date;
  readonly recordedAt: Date;
  readonly timeZone: string;
  readonly quest: QuestRef | undefined;
  readonly subject: string | undefined;
  readonly list: string | undefined;
}

// A task in a quest open to the user, in one of the quest's task lists.
// Only recurring tasks have a cadence and can cost health. watchedFrom marks when health began or the user
// joined the quest. done describes the current period for recurring tasks.
// checkOffs holds when each check-off counts.
interface WatchedTask {
  readonly key: string;
  readonly quest: QuestRef;
  readonly list: ListId;
  readonly text: string;
  readonly cadence: Cadence | undefined;
  readonly recurringSince: Date | undefined;
  readonly createdAt: Date;
  readonly timeZone: string;
  readonly watchedFrom: Date;
  readonly done: boolean;
  readonly active?: boolean;
  readonly checkOffs: readonly Date[];
  readonly movedCheckOffDays?: readonly string[] | undefined;
}

interface EssayWords {
  readonly id: number;
  readonly essay: ListId;
  readonly title: string;
  readonly quest: QuestRef;
  readonly at: Date;
  readonly words: number;
  readonly active: boolean;
}

interface FightEssay {
  readonly quest: QuestRef;
  readonly active: boolean;
}

// What health and the Activity Log are worked out from: the moment, when
// the user's health began, their time zone, which sets the log's days,
// their experience now, their events since their health began and the
// tasks in the quests open to them.
interface ActivityFacts {
  readonly now: Date;
  readonly since: Date;
  readonly timeZone: string;
  readonly counts: EventCounts;
  readonly events: readonly RecordedEvent[];
  readonly receivedHealing?: readonly ReceivedHealing[];
  readonly tasks: readonly WatchedTask[];
  readonly words?: readonly EssayWords[];
  readonly essays?: readonly FightEssay[];
  readonly fights: readonly Fight[];
  readonly name?: string;
}

interface ReceivedHealing {
  readonly id: string;
  readonly recordedAt: Date;
  readonly checkOffQuestId: QuestId | undefined;
  readonly quest: QuestRef | undefined;
  readonly subject: string | undefined;
}

// What an entry did: health and experience it gave, or took when negative.
interface EntryChange {
  readonly at: Date;
  readonly health: number;
  readonly experience: number;
}

// One line of the Activity Log: an event, or the damage one quest's missed
// tasks did at the end of their period. A check-off made after its period
// ended is at the end of that period, and says the date it was made
// (madeOn).
type ActivityEntry = EntryChange &
  (
    | {
        readonly kind: "checking-off";
        readonly quest: QuestRef | undefined;
        readonly task: string | undefined;
        readonly madeOn: LocalDate | undefined;
        readonly hits: readonly Hit[];
      }
    | {
        readonly kind: "healing";
        readonly eventId: string;
        readonly quest: QuestRef | undefined;
        readonly task: string | undefined;
      }
    | {
        readonly kind: "adding";
        readonly quest: QuestRef | undefined;
        readonly item: string | undefined;
        readonly list: string | undefined;
      }
    | {
        readonly kind: "completing-quests";
        readonly quest: QuestRef | undefined;
      }
    | {
        readonly kind: "writing";
        readonly eventId: string;
        readonly quest: QuestRef | undefined;
      }
    | (NightlyAttack & { readonly quest: QuestRef | undefined })
    | {
        readonly kind: "word-save";
        readonly eventId: number;
        readonly words: number;
        readonly title: string;
        readonly quest: QuestRef;
        readonly hits: readonly Hit[];
      }
    | {
        readonly kind: "missing";
        readonly quest: QuestRef | undefined;
        readonly tasks: readonly string[];
        readonly cadence: Cadence;
        readonly monster: Monster;
        readonly fightId: FightId;
        readonly questFight: boolean;
      }
    | {
        readonly kind: "fight-started" | FightOutcome;
        readonly monster: Monster;
        readonly quest: QuestRef | undefined;
        readonly actor: string | undefined;
        readonly questFight: boolean;
        readonly questName: string | undefined;
        readonly midnight: boolean;
        readonly fightId: FightId;
      }
  );

interface Hit {
  readonly damage: number;
  readonly monster: Monster;
  readonly quest: QuestRef | undefined;
}

interface Standing {
  readonly health: number;
  readonly experience: number;
}

// A day of the log in the user's time zone: its entries, oldest first,
// and where the user stood at its start and its end, or now for today.
interface ActivityDay {
  readonly date: LocalDate;
  readonly entries: readonly ActivityEntry[];
  readonly start: Standing;
  readonly end: Standing;
}

// A recurring task at stake tonight and the task list that holds it.
interface AtStakeTask {
  readonly text: string;
  readonly list: ListId;
}

// The damage one quest's recurring tasks will do at the coming midnight
// unless someone checks them off first.
interface MissedStake {
  readonly kind: "missing";
  readonly fightId: FightId;
  readonly monster: Monster;
  readonly quest: QuestRef;
  readonly tasks: readonly AtStakeTask[];
  readonly health: number;
}

type NightlyAttack = EntryChange & {
  readonly fightId: FightId;
  readonly monster: Monster;
} & (
    | { readonly kind: "bite" }
    | {
        readonly kind: "word-shortfall";
        readonly words: number;
        readonly goal: number;
      }
  );

type AtStake = MissedStake | NightlyAttack;

// How a fight ended, as the Activity Log records it for the reader.
// outcome is the fight's own, or on Home the reader's, who can be defeated
// while a quest fight goes on. yours is the reader's outcome when the log
// records one for them; experience is their Slaying's and health the
// damage the fight's missed periods did them.
interface FightResult {
  readonly fightId: FightId;
  readonly monster: Monster;
  readonly quest: QuestRef | undefined;
  readonly outcome: FightOutcome;
  readonly yours: FightOutcome | undefined;
  readonly experience: number;
  readonly health: number;
}

// The user's health now and their Activity Log: today first, then each
// earlier day with an entry, back to
// when their health began. Its days are in the user's time zone.
interface Activity {
  readonly experience: Experience;
  readonly bestiary: Bestiary;
  readonly fight: FightInProgress | undefined;
  // The reader's latest fight once it has ended for them.
  readonly fightResult: FightResult | undefined;
  // Each quest's latest fight once it has ended.
  readonly questFightResults: ReadonlyMap<QuestId, FightResult>;
  readonly questFights: readonly QuestFight[];
  readonly badlandsFightWork: DamageKinds;
  readonly questFightWork: ReadonlyMap<QuestId, DamageKinds>;
  readonly health: number;
  readonly timeZone: string;
  readonly today: LocalDate;
  readonly days: readonly ActivityDay[];
  readonly atStake: readonly AtStake[];
}

function clampHealth(health: number): number {
  return Math.min(MAX_HEALTH, Math.max(0, health));
}

// When an event counts in the log. A check-off made after its period
// ended counts at the last moment of that period, just before the
// midnight that ended it.
// Every other event counts when it was made.
function countedAt(event: RecordedEvent): Date {
  const { cadence, timeZone } = event;
  if (event.event !== "checking-off" || cadence === undefined) {
    return event.recordedAt;
  }
  const period = periodOf(localDate(event.gainedAt, timeZone), cadence);
  const end = startOfDate(addPeriods(period, cadence, 1), timeZone);
  const last = new Date(end.getTime() - 1);
  if (event.recordedAt < end) {
    return event.recordedAt;
  }
  return last;
}

// The entry an event makes, at the moment it counts. timeZone is the
// user's, whose dates the log reads in.
function eventEntry(
  event: RecordedEvent,
  at: Date,
  timeZone: string,
  hits: readonly Hit[],
): ActivityEntry {
  const experience = EVENT_KIND_WEIGHTS[event.event];
  if (event.event === "checking-off") {
    let madeOn: LocalDate | undefined;
    if (at < event.recordedAt) {
      madeOn = localDate(event.recordedAt, timeZone);
    }
    let health = 0;
    if (madeOn === undefined && event.cadence !== undefined) {
      health = HEALING;
    }
    return {
      kind: "checking-off",
      at,
      health,
      experience,
      hits,
      quest: event.quest,
      task: event.subject,
      madeOn,
    };
  }
  if (event.event === "adding") {
    return {
      kind: "adding",
      at,
      health: 0,
      experience,
      quest: event.quest,
      item: event.subject,
      list: event.list,
    };
  }
  if (event.event === "writing") {
    return {
      kind: "writing",
      eventId: event.id,
      at,
      health: 0,
      experience,
      quest: event.quest,
    };
  }
  return {
    kind: event.event,
    at,
    health: 0,
    experience,
    quest: event.quest,
  };
}

// The periods a task missed that damage the user: each period, from the
// one it was added in to the one before its current period, that ended
// after watchedFrom with no check-off for it, whenever made. Each comes as
// the moment it ended.
function missedPeriodEnds(
  task: WatchedTask,
  cadence: Cadence,
  since: Date,
  now: Date,
): readonly Date[] {
  const { timeZone, recurringSince } = task;
  const checkedPeriods = new Set([
    ...task.checkOffs.map((each) =>
      periodOf(localDate(each, timeZone), cadence),
    ),
    ...(task.movedCheckOffDays ?? []).map((day) => periodOf(day, cadence)),
  ]);
  const added = periodOf(localDate(task.createdAt, timeZone), cadence);
  let { watchedFrom } = task;
  if (since > watchedFrom) {
    watchedFrom = since;
  }
  if (recurringSince !== undefined && recurringSince > watchedFrom) {
    watchedFrom = recurringSince;
  }
  const watched = periodOf(localDate(watchedFrom, timeZone), cadence);
  const current = periodOf(localDate(now, timeZone), cadence);
  const ends: Date[] = [];
  let period = added;
  if (watched > period) {
    period = watched;
  }
  while (period < current) {
    const next = addPeriods(period, cadence, 1);
    const end = startOfDate(next, timeZone);
    if (!checkedPeriods.has(period) && end > watchedFrom) {
      ends.push(end);
    }
    period = next;
  }
  return ends;
}

// The damage entries: one for each quest and moment some of its tasks'
// periods ended missed, naming those tasks in list order.
function missedPeriods(
  tasks: readonly WatchedTask[],
  since: Date,
  now: Date,
): readonly MissedPeriods[] {
  const grouped = new Map<string, MissedPeriods>();
  for (const task of tasks) {
    const { cadence } = task;
    if (cadence !== undefined) {
      for (const end of missedPeriodEnds(task, cadence, since, now)) {
        const key = `${task.quest.id} ${end.getTime()} ${cadence}`;
        const group: MissedPeriods = grouped.get(key) ?? {
          quest: task.quest,
          at: end,
          cadence,
          tasks: [],
        };
        group.tasks.push(task.text);
        grouped.set(key, group);
      }
    }
  }
  return [...grouped.values()];
}

function damageEntry(missed: MissedPeriods, fight: Fight): ActivityEntry {
  let quest: QuestRef | undefined = missed.quest;
  if (fight.quest === null) {
    quest = undefined;
  }
  return {
    ...missed,
    quest,
    monster: fight.monster,
    fightId: fight.id,
    questFight: fight.quest !== undefined,
    kind: "missing",
    health: -fight.monster.missedRecurring * missed.tasks.length,
    experience: 0,
  };
}

function fightEntry(
  kind: "fight-started" | FightOutcome,
  at: Date,
  fight: Fight,
  midnight = false,
): ActivityEntry {
  let experience = 0;
  let actor: string | undefined;
  if (kind === "slaying") {
    experience = fight.monster.hitPoints;
  } else if (kind === "fight-started") {
    actor = fight.startedBy;
  } else if (kind === "fled") {
    actor = fight.fledBy;
  }
  return {
    kind,
    at,
    monster: fight.monster,
    quest: fight.quest ?? undefined,
    questName: fight.quest?.name,
    questFight: fight.quest !== undefined,
    midnight,
    actor,
    fightId: fight.id,
    health: 0,
    experience,
  };
}

interface Player {
  readonly facts: ActivityFacts;
  readonly watched: ReadonlyMap<string, WatchedTask>;
  readonly entries: ActivityEntry[];
  readonly engaged: Set<Battle>;
  readonly wordsByDay: ReadonlyMap<LocalDate, readonly EssayWords[]>;
  health: number;
}

interface Participation {
  readonly player: Player;
  readonly fighter: Fighter;
  readonly fight: Fight;
  checkOffs: number;
  healing: number;
  defeatedAt?: Date;
}

interface Battle {
  readonly participants: Participation[];
  readonly active: Map<Player, Participation>;
  damage: number;
  outcome?: FightOutcome;
  endedAt?: Date;
}

type PendingEntry =
  | {
      readonly kind: "event";
      readonly at: Date;
      readonly counted: Date;
      readonly player: Player;
      readonly event: RecordedEvent;
    }
  | {
      readonly kind: "words";
      readonly at: Date;
      readonly player: Player;
      readonly change: EssayWords;
      readonly experience: number;
    }
  | {
      readonly kind: "nightly";
      readonly at: Date;
      readonly player: Player;
      readonly battle: Battle;
      readonly entry: NightlyAttack;
    }
  | {
      readonly kind: "missed";
      readonly at: Date;
      readonly player: Player;
      readonly battle: Battle;
      readonly missed: MissedPeriods;
    }
  | {
      readonly kind: "fixed";
      readonly at: Date;
      readonly player: Player;
      readonly entry: ActivityEntry;
    }
  | {
      readonly kind: "join";
      readonly at: Date;
      readonly participant: Participation;
      readonly battle: Battle;
    }
  | {
      readonly kind: "leave";
      readonly at: Date;
      readonly participant: Participation;
      readonly battle: Battle;
    }
  | {
      readonly kind: "end-fight";
      readonly outcome: "fled" | "expired";
      readonly at: Date;
      readonly battle: Battle;
    };

const MIDNIGHT = 0;
const ENDING = 1;
const JOINING = 2;
const CHECKING = 3;

function priority(
  entry: PendingEntry,
): typeof MIDNIGHT | typeof ENDING | typeof JOINING | typeof CHECKING {
  if (entry.kind === "missed" || entry.kind === "nightly") {
    return MIDNIGHT;
  }
  if (entry.kind === "end-fight") {
    return ENDING;
  }
  if (
    entry.kind === "event" ||
    entry.kind === "words" ||
    entry.kind === "fixed"
  ) {
    return CHECKING;
  }
  return JOINING;
}

function place(player: Player, entry: ActivityEntry): void {
  const health = clampHealth(player.health + entry.health);
  if (entry.kind === "healing" && health === player.health) {
    return;
  }
  if (entry.health > 0) {
    const gained = health - player.health;
    if (
      gained > 0 &&
      (entry.kind === "checking-off" || entry.kind === "healing") &&
      localDate(entry.at, player.facts.timeZone) ===
        localDate(player.facts.now, player.facts.timeZone)
    ) {
      for (const battle of player.engaged) {
        const participant = battle.active.get(player);
        if (participant !== undefined) {
          participant.healing += gained;
        }
      }
    }
    player.entries.push({ ...entry, health: gained });
  } else {
    player.entries.push(entry);
  }
  player.health = health;
}

function leaveBattle(
  battle: Battle,
  participant: Participation,
  {
    at,
    outcome,
    midnight,
  }: {
    readonly at: Date;
    readonly outcome: FightOutcome | null;
    readonly midnight: boolean;
  },
): void {
  const { player, fight } = participant;
  battle.active.delete(player);
  player.engaged.delete(battle);
  if (outcome === "defeated") {
    participant.defeatedAt = at;
  }
  if (outcome !== null) {
    place(player, fightEntry(outcome, at, fight, midnight));
  }
}

function endBattle(battle: Battle, outcome: FightOutcome, at: Date): void {
  battle.outcome = outcome;
  battle.endedAt = at;
  for (const participant of battle.active.values()) {
    leaveBattle(battle, participant, { outcome, at, midnight: false });
  }
}

function finishIfEmpty(battle: Battle, at: Date): void {
  if (battle.active.size === 0) {
    let outcome: FightOutcome = "fled";
    if (
      battle.participants.some(({ defeatedAt }) => defeatedAt !== undefined)
    ) {
      outcome = "defeated";
    }
    endBattle(battle, outcome, at);
  }
}

function defeat(player: Player, at: Date, midnight: boolean): void {
  if (player.health > 0) {
    return;
  }
  for (const battle of player.engaged) {
    const participant = battle.active.get(player);
    if (participant !== undefined) {
      leaveBattle(battle, participant, { outcome: "defeated", at, midnight });
      finishIfEmpty(battle, at);
    }
  }
}

function inScope(
  fight: Fight,
  work: { readonly quest: QuestRef; readonly active?: boolean },
): boolean {
  if (fight.quest === undefined) {
    return work.active !== false;
  }
  return (fight.scope ?? fight.quest?.id) === work.quest.id;
}

// Damage is counted in half-word units so repeated fractional hits add exactly.
const DAMAGE_PER_POINT: number = WORDS_PER_EXPERIENCE * 2;

function hitBattle(
  battle: Battle,
  fight: Fight,
  damage: number,
  hits: Hit[],
): boolean {
  battle.damage += damage;
  hits.push({
    monster: fight.monster,
    quest: fight.quest ?? undefined,
    damage: damage / DAMAGE_PER_POINT,
  });
  return battle.damage >= fight.monster.hitPoints * DAMAGE_PER_POINT;
}

function checkOffCanHit(
  { fighter, fight }: Participation,
  event: RecordedEvent,
  counted: Date,
  task: WatchedTask | undefined,
): boolean {
  if (
    counted <= fighter.joinedAt ||
    (fight.deadline !== undefined && event.recordedAt >= fight.deadline)
  ) {
    return false;
  }
  if (task !== undefined) {
    return (
      inScope(fight, task) &&
      counted >= task.createdAt &&
      counted >= task.watchedFrom &&
      (event.cadence === undefined ||
        task.recurringSince === undefined ||
        counted >= task.recurringSince)
    );
  }
  const scope = fight.scope ?? fight.quest?.id;
  if (scope !== undefined) {
    return scope === (event.questId ?? event.quest?.id);
  }
  return event.quest !== undefined;
}

function replayEvent({
  at,
  counted,
  player,
  event,
}: Extract<PendingEntry, { kind: "event" }>): void {
  const hits: Hit[] = [];
  const slaying: Battle[] = [];
  const task = player.watched.get(event.taskKey);
  if (event.event === "checking-off") {
    for (const battle of player.engaged) {
      const participant = battle.active.get(player);
      if (
        participant !== undefined &&
        checkOffCanHit(participant, event, counted, task)
      ) {
        const {
          fight,
          fight: { monster },
        } = participant;
        const { recurring, oneOff } = damageMultipliers(monster);
        let multiplier = recurring;
        if (event.cadence === undefined) {
          multiplier = oneOff;
        }
        if (
          localDate(at, player.facts.timeZone) ===
          localDate(player.facts.now, player.facts.timeZone)
        ) {
          participant.checkOffs += 1;
        }
        if (
          multiplier > 0 &&
          hitBattle(battle, fight, multiplier * DAMAGE_PER_POINT, hits)
        ) {
          slaying.push(battle);
        }
      }
    }
  }
  place(player, eventEntry(event, at, player.facts.timeZone, hits));
  for (const battle of slaying) {
    endBattle(battle, "slaying", at);
  }
}

function replayWords({
  player,
  change,
  experience,
  at,
}: Extract<PendingEntry, { kind: "words" }>): void {
  const hits: Hit[] = [];
  const slaying: Battle[] = [];
  for (const battle of player.engaged) {
    const participant = battle.active.get(player);
    if (participant !== undefined && at > participant.fighter.joinedAt) {
      const { fight } = participant;
      const damage = change.words * 2 * damageMultipliers(fight.monster).words;
      if (
        damage > 0 &&
        inScope(fight, change) &&
        hitBattle(battle, fight, damage, hits)
      ) {
        slaying.push(battle);
      }
    }
  }
  if (experience > 0 || hits.length > 0) {
    place(player, {
      kind: "word-save",
      at,
      experience,
      health: 0,
      hits,
      eventId: change.id,
      title: change.title,
      quest: change.quest,
      words: change.words,
    });
  }
  for (const battle of slaying) {
    endBattle(battle, "slaying", at);
  }
}

function wordsOn(player: Player, fight: Fight, day: LocalDate): number {
  return (player.wordsByDay.get(day) ?? []).reduce((total, change) => {
    if (inScope(fight, change)) {
      return total + change.words;
    }
    return total;
  }, 0);
}

function nightlyAttacks(
  fight: Fight,
  at: Date,
  words: number,
): readonly NightlyAttack[] {
  const { id: fightId, monster } = fight;
  const attacks: NightlyAttack[] = [];
  if (monster.bite > 0) {
    attacks.push({
      kind: "bite",
      at,
      fightId,
      monster,
      health: -monster.bite,
      experience: 0,
    });
  }
  if (monster.wordShortfall !== undefined) {
    const damage = shortfallDamage(monster.wordShortfall, words);
    if (damage > 0) {
      attacks.push({
        kind: "word-shortfall",
        at,
        fightId,
        monster,
        words,
        goal: monster.wordShortfall.goal,
        health: -damage,
        experience: 0,
      });
    }
  }
  return attacks;
}

function addFight(
  pending: PendingEntry[],
  battles: Map<FightId, Battle>,
  player: Player,
  fight: Fight,
): void {
  const { now, tasks, timeZone } = player.facts;
  const { deadline } = fight;
  let battle = battles.get(fight.id);
  if (battle === undefined) {
    battle = { participants: [], active: new Map(), damage: 0 };
    battles.set(fight.id, battle);
    if (deadline !== undefined && deadline <= now) {
      pending.push({
        kind: "end-fight",
        outcome: "expired",
        at: deadline,
        battle,
      });
    }
    const closed = fight.fledAt ?? fight.closedAt;
    if (closed !== undefined && closed <= now) {
      pending.push({
        kind: "end-fight",
        outcome: "fled",
        at: closed,
        battle,
      });
    }
  }
  for (const fighter of fight.fighters) {
    const { joinedAt, reason, leftAt } = fighter;
    if (joinedAt <= now && (fight.fledAt === null || joinedAt < fight.fledAt)) {
      const participant = {
        player,
        fight,
        fighter,
        checkOffs: 0,
        healing: 0,
      };
      battle.participants.push(participant);
      pending.push({ kind: "join", at: joinedAt, participant, battle });
      if (leftAt !== null && leftAt <= now && reason !== "closed") {
        pending.push({ kind: "leave", at: leftAt, participant, battle });
      }
      const until = new Date(
        Math.min(
          now.getTime(),
          deadline?.getTime() ?? Number.POSITIVE_INFINITY,
          fight.fledAt?.getTime() ?? Number.POSITIVE_INFINITY,
          fight.closedAt?.getTime() ?? Number.POSITIVE_INFINITY,
          leftAt?.getTime() ?? Number.POSITIVE_INFINITY,
        ),
      );
      if (fight.monster.missedRecurring > 0) {
        for (const missed of missedPeriods(
          tasks.filter((task) => inScope(fight, task)),
          joinedAt,
          until,
        )) {
          pending.push({
            kind: "missed",
            at: missed.at,
            player,
            battle,
            missed,
          });
        }
      }
      if (fight.monster.bite > 0 || fight.monster.wordShortfall !== undefined) {
        let day = localDate(joinedAt, timeZone);
        const last = localDate(until, timeZone);
        while (day < last) {
          const next = addDays(day, 1);
          const at = startOfDate(next, timeZone);
          for (const entry of nightlyAttacks(
            fight,
            at,
            wordsOn(player, fight, day),
          )) {
            pending.push({ kind: "nightly", at, player, battle, entry });
          }
          day = next;
        }
      }
    }
  }
}

function replayDeparture({
  at,
  battle,
  participant,
}: Extract<PendingEntry, { kind: "leave" }>): void {
  const { player, fighter } = participant;
  if (battle.active.get(player) !== participant) {
    return;
  }
  let outcome: FightOutcome | null = null;
  if (fighter.reason === "fled" && participant.fight.quest === undefined) {
    outcome = "fled";
  }
  leaveBattle(battle, participant, {
    outcome,
    at,
    midnight: false,
  });
  finishIfEmpty(battle, at);
}

function byTime(a: PendingEntry, b: PendingEntry): number {
  const order = a.at.getTime() - b.at.getTime() || priority(a) - priority(b);
  if (order === 0 && a.kind === "join" && b.kind === "leave") {
    return -1;
  }
  if (order === 0 && a.kind === "leave" && b.kind === "join") {
    return 1;
  }
  if (order === 0 && a.kind === "event" && b.kind === "event") {
    return a.event.id.localeCompare(b.event.id);
  }
  return order;
}

function replayTimeline(pending: PendingEntry[]): void {
  const ordered = pending.sort(byTime);
  const hitAtMidnight = new Set<Player>();
  const joining = new Set<Player>();
  for (const [index, item] of ordered.entries()) {
    if (item.kind === "end-fight") {
      if (item.battle.outcome === undefined) {
        endBattle(item.battle, item.outcome, item.at);
      }
    } else if (item.kind === "leave") {
      replayDeparture(item);
    } else if (item.kind === "join") {
      const { participant, battle } = item;
      const { player } = participant;
      if (battle.outcome === undefined) {
        battle.active.set(player, participant);
        player.engaged.add(battle);
        joining.add(player);
        place(player, fightEntry("fight-started", item.at, participant.fight));
      }
    } else if (item.kind === "event") {
      replayEvent(item);
    } else if (item.kind === "words") {
      replayWords(item);
    } else if (item.kind === "fixed") {
      place(item.player, item.entry);
    } else {
      const participant = item.battle.active.get(item.player);
      if (participant !== undefined) {
        if (item.kind === "missed") {
          place(item.player, damageEntry(item.missed, participant.fight));
        } else {
          place(item.player, {
            ...item.entry,
            quest: participant.fight.quest ?? undefined,
          });
        }
        hitAtMidnight.add(item.player);
      }
    }
    const next = ordered[index + 1];
    if (next?.at.getTime() !== item.at.getTime() || priority(next) > MIDNIGHT) {
      for (const player of hitAtMidnight) {
        defeat(player, item.at, true);
      }
      hitAtMidnight.clear();
    }
    if (next?.at.getTime() !== item.at.getTime() || priority(next) > JOINING) {
      for (const player of joining) {
        defeat(player, item.at, false);
      }
      joining.clear();
    }
  }
}

interface ReplayedResult {
  readonly outcome: FightOutcome;
  readonly endedAt: Date;
}

interface ActivityReplay {
  readonly defeats: ReadonlyMap<FighterId, Date>;
  readonly activity: Activity;
  readonly results: ReadonlyMap<FightId, ReplayedResult>;
}

function writingKey(essay: string, at: Date): string {
  return `${essay} ${at.getTime()}`;
}

function addWritingExperience(
  event: RecordedEvent,
  writing: Map<string, number>,
): boolean {
  if (event.event === "writing" && event.source !== undefined) {
    const [essay = ""] = event.source.split(":");
    const key = writingKey(essay, event.recordedAt);
    const experience = writing.get(key);
    if (experience !== undefined) {
      writing.set(key, experience + EVENT_KIND_WEIGHTS.writing);
      return true;
    }
  }
  return false;
}

function addHealing(
  pending: PendingEntry[],
  player: Player,
  event: Pick<ReceivedHealing, "id" | "recordedAt" | "quest" | "subject">,
): void {
  const entry: ActivityEntry = {
    kind: "healing",
    eventId: event.id,
    at: event.recordedAt,
    health: HEALING,
    experience: 0,
    quest: event.quest,
    task: event.subject,
  };
  pending.push({ kind: "fixed", player, at: entry.at, entry });
}

function addEvents(pending: PendingEntry[], player: Player): void {
  const { facts: own } = player;
  for (const event of own.receivedHealing ?? []) {
    if (event.recordedAt >= own.since && event.recordedAt <= own.now) {
      addHealing(pending, player, event);
    }
  }
  const writing = new Map<string, number>();
  for (const change of own.words ?? []) {
    writing.set(writingKey(change.essay, change.at), 0);
  }
  for (const event of own.events) {
    if (
      event.recordedAt >= own.since &&
      event.recordedAt <= own.now &&
      !addWritingExperience(event, writing)
    ) {
      const counted = countedAt(event);
      let at = counted;
      if (counted < own.since) {
        at = event.recordedAt;
      }
      pending.push({ kind: "event", player, event, at, counted });
      if (
        event.event === "checking-off" &&
        event.cadence !== undefined &&
        at < event.recordedAt
      ) {
        addHealing(pending, player, event);
      }
    }
  }
  for (const change of own.words ?? []) {
    if (change.at >= own.since && change.at <= own.now) {
      const key = writingKey(change.essay, change.at);
      const experience = writing.get(key) ?? 0;
      writing.delete(key);
      pending.push({
        kind: "words",
        at: change.at,
        player,
        change,
        experience,
      });
    }
  }
}

function replayActivity(
  user: UserId,
  facts: ReadonlyMap<UserId, ActivityFacts>,
): ActivityReplay {
  const pending: PendingEntry[] = [];
  const battles = new Map<FightId, Battle>();
  const players = new Map<UserId, Player>();
  for (const [id, own] of facts) {
    const player: Player = {
      facts: own,
      entries: [],
      watched: new Map(own.tasks.map((task) => [task.key, task])),
      wordsByDay: Map.groupBy(own.words ?? [], ({ at }) =>
        localDate(at, own.timeZone),
      ),
      engaged: new Set(),
      health: MAX_HEALTH,
    };
    players.set(id, player);
    addEvents(pending, player);
    for (const fight of own.fights) {
      addFight(pending, battles, player, fight);
    }
  }
  replayTimeline(pending);
  const results = new Map<FightId, ReplayedResult>();
  const defeats = new Map<FighterId, Date>();
  for (const [id, battle] of battles) {
    for (const { fighter, defeatedAt } of battle.participants) {
      if (defeatedAt !== undefined) {
        defeats.set(fighter.id, defeatedAt);
      }
    }
    const { outcome, endedAt } = battle;
    if (outcome !== undefined && endedAt !== undefined) {
      results.set(id, { outcome, endedAt });
    }
  }
  const player = players.get(user);
  if (player === undefined) {
    throw new Error("Missing activity facts for the reader");
  }
  return { activity: activityOf(player, battles, results), defeats, results };
}

// The day of the log an entry belongs to. Damage lands at the midnight that
// ends its period, so it closes the day before.
function dayOf(entry: ActivityEntry, timeZone: string): LocalDate {
  if (
    entry.kind === "missing" ||
    entry.kind === "bite" ||
    entry.kind === "word-shortfall" ||
    (entry.kind === "defeated" && entry.midnight)
  ) {
    return localDate(new Date(entry.at.getTime() - 1), timeZone);
  }
  return localDate(entry.at, timeZone);
}

// The damage due at the coming midnight, by quest: each watched task not
// checked off whose current period ends at its quest's next midnight.
function atStakeTonight(
  tasks: readonly WatchedTask[],
  now: Date,
  fight: FightInProgress | undefined,
): readonly MissedStake[] {
  if (fight === undefined || fight.monster.missedRecurring === 0) {
    return [];
  }
  const { monster } = fight;
  const grouped = new Map<QuestId, { quest: QuestRef; tasks: AtStakeTask[] }>();
  for (const task of tasks) {
    const today = localDate(now, task.timeZone);
    if (
      task.cadence !== undefined &&
      !task.done &&
      addPeriods(today, task.cadence, 1) === addDays(today, 1) &&
      (fight.deadline === undefined ||
        startOfDate(addDays(today, 1), task.timeZone) <= fight.deadline.at)
    ) {
      const group = grouped.get(task.quest.id) ?? {
        quest: task.quest,
        tasks: [],
      };
      group.tasks.push({ text: task.text, list: task.list });
      grouped.set(task.quest.id, group);
    }
  }
  return [...grouped.values()].map(({ quest, tasks: due }) => ({
    quest,
    kind: "missing",
    fightId: fight.id,
    tasks: due,
    health: -monster.missedRecurring * due.length,
    monster,
  }));
}

function fighterNames(battle: Battle, reader: Player): readonly FighterName[] {
  const others = [...battle.active.keys()]
    .flatMap((player) => {
      if (player === reader || player.facts.name === undefined) {
        return [];
      }
      return [{ name: player.facts.name, yourself: false }];
    })
    .toSorted((a, b) => a.name.localeCompare(b.name));
  if (battle.active.has(reader)) {
    return [{ name: reader.facts.name ?? "", yourself: true }, ...others];
  }
  return others;
}

interface FightEffects {
  yours: FightOutcome | undefined;
  experience: number;
  health: number;
}

// Project every result from the same ordered Activity Log entries. A
// fighter can leave a quest fight before the fight itself ends, so the
// reader's latest result and each quest's latest ended fight are distinct.
function fightResultsOf(
  entries: readonly ActivityEntry[],
  fights: readonly Fight[],
  outcomes: ReadonlyMap<FightId, ReplayedResult>,
): {
  readonly latest: FightResult | undefined;
  readonly byQuest: ReadonlyMap<QuestId, FightResult>;
} {
  const effects = new Map<FightId, FightEffects>();
  let latestFightId: FightId | undefined;
  for (const entry of entries) {
    if ("fightId" in entry) {
      if (entry.kind === "fight-started") {
        latestFightId = entry.fightId;
      } else {
        const { fightId, kind, experience, health } = entry;
        const current = effects.get(fightId) ?? {
          yours: undefined,
          experience: 0,
          health: 0,
        };
        if (
          kind === "missing" ||
          kind === "bite" ||
          kind === "word-shortfall"
        ) {
          current.health += health;
        } else {
          current.yours = kind;
          current.experience += experience;
        }
        effects.set(fightId, current);
      }
    }
  }

  function resultOf(fight: Fight, outcome: FightOutcome): FightResult {
    const summary = effects.get(fight.id);
    return {
      fightId: fight.id,
      monster: fight.monster,
      quest: fight.quest ?? undefined,
      outcome,
      yours: summary?.yours,
      experience: summary?.experience ?? 0,
      health: summary?.health ?? 0,
    };
  }

  const byQuest = new Map<QuestId, FightResult>();
  for (const fight of fights) {
    if (fight.quest !== undefined && fight.quest !== null) {
      byQuest.delete(fight.quest.id);
      const outcome = outcomes.get(fight.id);
      if (outcome !== undefined) {
        byQuest.set(fight.quest.id, resultOf(fight, outcome.outcome));
      }
    }
  }
  let latest: FightResult | undefined;
  if (latestFightId !== undefined) {
    const fight = fights.find((each) => each.id === latestFightId);
    const summary = effects.get(latestFightId);
    if (fight !== undefined && summary?.yours !== undefined) {
      latest = resultOf(fight, summary.yours);
    }
  }
  return { latest, byQuest };
}

// The user's health and Activity Log from the facts.
function activityOf(
  player: Player,
  battles: ReadonlyMap<FightId, Battle>,
  results: ReadonlyMap<FightId, ReplayedResult>,
): Activity {
  const { facts, entries } = player;
  const { now, timeZone } = facts;
  const fightResults = fightResultsOf(entries, facts.fights, results);
  let fight: FightInProgress | undefined;
  const questFightResults = fightResults.byQuest;
  const questFights: QuestFight[] = [];
  const questFightWork = new Map<QuestId, DamageKinds>();
  const badlandsFightWork = { recurring: 0, oneOff: 0, words: 0 };
  const noWork = { recurring: 0, oneOff: 0, words: 0 };
  function countWork(
    quest: QuestId,
    active: boolean,
    kind: keyof DamageKinds,
  ): void {
    const work = questFightWork.get(quest) ?? noWork;
    questFightWork.set(quest, { ...work, [kind]: work[kind] + 1 });
    if (active) {
      badlandsFightWork[kind] += 1;
    }
  }
  for (const task of facts.tasks) {
    if (task.cadence !== undefined) {
      countWork(task.quest.id, task.active !== false, "recurring");
    } else if (!task.done) {
      countWork(task.quest.id, task.active !== false, "oneOff");
    }
  }
  for (const essay of facts.essays ?? []) {
    countWork(essay.quest.id, essay.active, "words");
  }
  const atStake: AtStake[] = [];
  for (const record of facts.fights) {
    const battle = battles.get(record.id);
    if (battle !== undefined) {
      const { id, monster, quest } = record;
      if (battle.outcome === undefined) {
        const participating = battle.active.has(player);
        let deadline: FightDeadline | undefined;
        if (record.deadline !== undefined) {
          deadline = {
            at: record.deadline,
            timeLeft: record.deadline.getTime() - now.getTime(),
          };
        }
        const current = {
          id,
          monster,
          participating,
          hitPointsLeft:
            (monster.hitPoints * DAMAGE_PER_POINT - battle.damage) /
            DAMAGE_PER_POINT,
          wordsToday: wordsOn(player, record, localDate(now, timeZone)),
          checkOffsToday: battle.active.get(player)?.checkOffs ?? 0,
          healingToday: battle.active.get(player)?.healing ?? 0,
          deadline,
          fighters: fighterNames(battle, player),
          defeated: battle.participants.some(
            (each) => each.player === player && each.defeatedAt !== undefined,
          ),
        };
        if (quest !== undefined && quest !== null && battle.active.size > 0) {
          questFights.push({ ...current, quest });
        }
        if (participating) {
          fight = current;
          if (quest !== undefined && quest !== null) {
            fight = { ...current, quest };
          }
          atStake.push(
            ...atStakeTonight(
              facts.tasks.filter((task) => inScope(record, task)),
              now,
              fight,
            ),
          );
          const midnight = startOfDate(
            addDays(localDate(now, timeZone), 1),
            timeZone,
          );
          if (record.deadline === undefined || midnight <= record.deadline) {
            atStake.push(
              ...nightlyAttacks(record, midnight, current.wordsToday),
            );
          }
        }
      }
    }
  }
  const slayings = entries.flatMap((entry) => {
    if (entry.kind === "slaying") {
      return [entry];
    }
    return [];
  });
  const experienceNow = experienceOf(
    { ...facts.counts, slaying: slayings.length },
    slayings.reduce((sum, entry) => sum + entry.experience, 0),
  );
  const today = localDate(now, timeZone);
  const byDay = new Map<LocalDate, ActivityEntry[]>([[today, []]]);
  const healthAfter = new Map<LocalDate, number>();
  let health = MAX_HEALTH;
  for (const entry of entries) {
    health = clampHealth(health + entry.health);
    const day = dayOf(entry, timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    healthAfter.set(day, health);
  }
  const dates = [...byDay.keys()].toSorted().toReversed();
  // Walking back from now: each day ends where the next began.
  const days: ActivityDay[] = [];
  let { experience } = experienceNow;
  let healthEnd = health;
  for (const date of dates) {
    const dayEntries = byDay.get(date) ?? [];
    const gained = dayEntries.reduce((sum, each) => sum + each.experience, 0);
    const end = { health: healthEnd, experience };
    const before = dates.find((each) => each < date);
    let healthStart = MAX_HEALTH;
    if (before !== undefined) {
      healthStart = healthAfter.get(before) ?? MAX_HEALTH;
    }
    experience -= gained;
    days.push({
      date,
      entries: dayEntries,
      start: { health: healthStart, experience },
      end,
    });
    healthEnd = healthStart;
  }
  return {
    health,
    timeZone,
    today,
    days,
    atStake,
    experience: experienceNow,
    bestiary: bestiaryOf(slayings, experienceNow.circle, timeZone),
    fight,
    fightResult: fightResults.latest,
    questFightResults,
    questFights,
    badlandsFightWork,
    questFightWork,
  };
}

export type { QuestRef } from "@/fights/fight.ts";
export type {
  Activity,
  ActivityDay,
  ActivityEntry,
  ActivityFacts,
  ActivityReplay,
  AtStake,
  EssayWords,
  FightEssay,
  FightResult,
  NightlyAttack,
  ReceivedHealing,
  RecordedEvent,
  Standing,
  WatchedTask,
};
export { HEALING, MAX_HEALTH, replayActivity };
