// Replays health, fights and the Activity Log from their facts.
// Missed periods and deadlines replay at their original times. A late
// check-off counts inside its period, with healing at the time it was made.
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
  FighterHistory,
  FighterId,
  FighterName,
  FightId,
  FightInProgress,
  MissedPeriods,
  ParticipantResult,
  QuestFight,
  QuestRef,
  SettledFight,
} from "@/fights/fight.ts";
import type { Monster } from "@/fights/monsters.ts";
import type { QuestId, UserId } from "@/ids.ts";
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
const HEALING = 1;

// One of the user's events since their health began. gainedAt is when it
// counts, recordedAt when they did it. A check-off of a recurring task
// carries its cadence; one of a one-off task, or of a task that is gone,
// has none. timeZone is the quest owner's, whose midnights end its periods.
// quest and subject (the task's or list item's text) are undefined once
// they are gone.
interface RecordedEvent {
  readonly id: string;
  readonly event: RecordedEventKind;
  readonly taskKey: string;
  readonly cadence: Cadence | undefined;
  readonly gainedAt: Date;
  readonly recordedAt: Date;
  readonly timeZone: string;
  readonly quest: QuestRef | undefined;
  readonly subject: string | undefined;
  readonly list: string | undefined;
}

// A task in a quest open to the user. Only recurring tasks have a cadence
// and can cost health. watchedFrom marks when health began or the user
// joined the quest. done describes the current period for recurring tasks.
// checkOffs holds when each check-off counts.
interface WatchedTask {
  readonly key: string;
  readonly quest: QuestRef;
  readonly text: string;
  readonly cadence: Cadence | undefined;
  readonly recurringSince: Date | undefined;
  readonly createdAt: Date;
  readonly timeZone: string;
  readonly watchedFrom: Date;
  readonly done: boolean;
  readonly active?: boolean;
  readonly checkOffs: readonly Date[];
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
  readonly tasks: readonly WatchedTask[];
  readonly fights: readonly Fight[];
  readonly name?: string;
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
        readonly kind: "fight-started" | SettledFight["outcome"];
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

// The damage one quest's recurring tasks will do at the coming midnight
// unless someone checks them off first.
interface AtStake {
  readonly fightId: FightId;
  readonly monster: Monster;
  readonly quest: QuestRef;
  readonly tasks: readonly string[];
  readonly health: number;
}

// The user's health now and their Activity Log: today, which began at
// todayBegan, first, always, then each earlier day with an entry, back to
// when their health began. Its days are in the user's time zone.
interface Activity {
  readonly experience: Experience;
  readonly bestiary: Bestiary;
  readonly fight: FightInProgress | undefined;
  readonly result: SettledFight | undefined;
  readonly expiredFight?: Monster | undefined;
  readonly expiredQuestFights?: ReadonlyMap<QuestId, Monster>;
  readonly questFights: readonly QuestFight[];
  readonly questFightTasks: ReadonlyMap<QuestId, number>;
  readonly homeFightTasks: number;
  readonly health: number;
  readonly timeZone: string;
  readonly today: LocalDate;
  readonly todayBegan: Date;
  readonly days: readonly ActivityDay[];
  readonly atStake: readonly AtStake[];
}

// Today's damage and healing, for Home: how much, from which tasks, and
// the Activity Log day that lists it. Damage lands at its quest owner's
// midnight, so it can sit on the user's yesterday, today or both; day is
// the newest of those, which sits above the other in the log, or today
// when there is none.
interface TodayTotals {
  readonly damage: {
    readonly amount: number;
    readonly tasks: readonly string[];
    readonly monsters: readonly string[];
    readonly day: LocalDate;
  };
  readonly healing: {
    readonly amount: number;
    readonly tasks: readonly string[];
    readonly day: LocalDate;
  };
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
    if (
      event.cadence !== undefined &&
      at.getTime() === event.recordedAt.getTime()
    ) {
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
  const checkedPeriods = new Set(
    task.checkOffs.map((each) => periodOf(localDate(each, timeZone), cadence)),
  );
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
    health: -fight.monster.attack * missed.tasks.length,
    experience: 0,
  };
}

function fightEntry(
  kind: "fight-started" | SettledFight["outcome"],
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
    questName: fight.quest?.name ?? fight.settled?.questName,
    questFight: fight.quest !== undefined,
    midnight,
    actor,
    fightId: fight.id,
    health: 0,
    experience,
  };
}

interface Player {
  readonly id: UserId;
  readonly facts: ActivityFacts;
  readonly watched: ReadonlyMap<string, WatchedTask>;
  readonly entries: ActivityEntry[];
  readonly engaged: Set<Battle>;
  readonly savedHits: Map<string, Hit[]>;
  health: number;
}

interface Participation {
  readonly player: Player;
  readonly fighter: Fighter;
  readonly fight: Fight;
  readonly hits: string[];
  readonly damage: MissedPeriods[];
  joined: boolean;
  end?: {
    readonly at: Date;
    readonly outcome: ParticipantResult["outcome"];
    readonly midnight: boolean;
  };
}

interface Battle {
  readonly fight: Fight;
  readonly participants: Participation[];
  readonly active: Map<Player, Participation>;
  hits: number;
  outcome?: SettledFight["outcome"];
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
  if (
    entry.kind === "missed" ||
    (entry.kind === "fixed" &&
      (entry.entry.kind === "missing" ||
        (entry.entry.kind === "defeated" && entry.entry.midnight)))
  ) {
    return MIDNIGHT;
  }
  if (entry.kind === "end-fight") {
    return ENDING;
  }
  if (
    entry.kind === "event" ||
    (entry.kind === "fixed" && entry.entry.kind === "healing")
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
    player.entries.push({ ...entry, health: health - player.health });
  } else {
    player.entries.push(entry);
  }
  player.health = health;
}

function leaveBattle(
  battle: Battle,
  participant: Participation,
  end: NonNullable<Participation["end"]>,
): void {
  const { player, fight } = participant;
  const { at, outcome, midnight } = end;
  participant.end = end;
  battle.active.delete(player);
  player.engaged.delete(battle);
  if (outcome !== null) {
    place(player, fightEntry(outcome, at, fight, midnight));
  }
}

function endBattle(
  battle: Battle,
  outcome: SettledFight["outcome"],
  at: Date,
): void {
  battle.outcome = outcome;
  battle.endedAt = at;
  for (const participant of battle.active.values()) {
    leaveBattle(battle, participant, { outcome, at, midnight: false });
  }
}

function finishIfEmpty(battle: Battle, at: Date): void {
  if (battle.active.size === 0) {
    let outcome: SettledFight["outcome"] = "fled";
    if (battle.participants.some(({ end }) => end?.outcome === "defeated")) {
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

function inScope(fight: Fight, task: WatchedTask): boolean {
  if (fight.quest === undefined) {
    return task.active !== false;
  }
  return fight.quest?.id === task.quest.id;
}

function replayEvent({
  at,
  counted,
  player,
  event,
}: Extract<PendingEntry, { kind: "event" }>): void {
  const hits = [...(player.savedHits.get(event.id) ?? [])];
  const slaying: Battle[] = [];
  const task = player.watched.get(event.taskKey);
  for (const battle of player.engaged) {
    const participant = battle.active.get(player);
    if (participant !== undefined) {
      const { fighter, fight } = participant;
      const hit =
        fighter.history?.hits.includes(event.id) ??
        (event.event === "checking-off" &&
          task !== undefined &&
          counted >= task.createdAt &&
          counted >= task.watchedFrom &&
          (event.cadence === undefined ||
            task.recurringSince === undefined ||
            counted >= task.recurringSince) &&
          counted > fight.startedAt &&
          counted > fighter.joinedAt &&
          (fight.deadline === undefined || event.recordedAt < fight.deadline) &&
          inScope(fight, task));
      if (hit) {
        hits.push({ monster: fight.monster, quest: fight.quest ?? undefined });
        participant.hits.push(event.id);
        battle.hits += 1;
        if (battle.hits === fight.monster.hitPoints) {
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

function addSavedFight(
  pending: PendingEntry[],
  player: Player,
  fight: Fight,
  result: ParticipantResult,
): void {
  function fixed(entry: ActivityEntry): void {
    pending.push({ kind: "fixed", at: entry.at, player, entry });
  }
  fixed(fightEntry("fight-started", result.joinedAt, fight));
  for (const id of result.hits) {
    const hits = player.savedHits.get(id) ?? [];
    hits.push({ monster: fight.monster, quest: fight.quest ?? undefined });
    player.savedHits.set(id, hits);
  }
  for (const missed of result.damage) {
    fixed(damageEntry(missed, fight));
  }
  if (result.outcome !== null) {
    fixed(
      fightEntry(
        result.outcome,
        result.endedAt,
        fight,
        result.midnight ?? result.outcome === "defeated",
      ),
    );
  }
}

function addFight(
  pending: PendingEntry[],
  battles: Map<FightId, Battle>,
  player: Player,
  fight: Fight,
): void {
  if (fight.settled !== undefined) {
    const { [player.id]: result } = fight.settled.participants;
    if (result !== undefined) {
      addSavedFight(pending, player, fight, result);
    }
    return;
  }
  const { now, tasks } = player.facts;
  const { deadline } = fight;
  let battle = battles.get(fight.id);
  if (battle === undefined) {
    battle = { fight, participants: [], active: new Map(), hits: 0 };
    battles.set(fight.id, battle);
    if (deadline !== undefined && deadline <= now) {
      pending.push({
        kind: "end-fight",
        outcome: "expired",
        at: deadline,
        battle,
      });
    }
    if (fight.fledAt !== null) {
      pending.push({
        kind: "end-fight",
        outcome: "fled",
        at: fight.fledAt,
        battle,
      });
    }
  }
  for (const fighter of fight.fighters) {
    const { joinedAt, leftAt, reason, history } = fighter;
    if (joinedAt <= now && (fight.fledAt === null || joinedAt < fight.fledAt)) {
      const participant = {
        player,
        fight,
        fighter,
        joined: false,
        hits: [],
        damage: [],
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
          leftAt?.getTime() ?? Number.POSITIVE_INFINITY,
        ),
      );
      const damage =
        history?.damage ??
        missedPeriods(
          tasks.filter((task) => inScope(fight, task)),
          joinedAt,
          until,
        );
      for (const missed of damage) {
        if (missed.at <= until) {
          pending.push({
            kind: "missed",
            at: missed.at,
            player,
            battle,
            missed,
          });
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
  let outcome: ParticipantResult["outcome"] = null;
  if (fighter.reason === "defeated") {
    outcome = "defeated";
  } else if (
    fighter.reason === "fled" &&
    participant.fight.quest === undefined
  ) {
    outcome = "fled";
  }
  leaveBattle(battle, participant, {
    outcome,
    at,
    midnight: outcome === "defeated",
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
        participant.joined = true;
        battle.active.set(player, participant);
        player.engaged.add(battle);
        joining.add(player);
        place(player, fightEntry("fight-started", item.at, participant.fight));
      }
    } else if (item.kind === "event") {
      replayEvent(item);
    } else if (item.kind === "fixed") {
      place(item.player, item.entry);
      if (item.entry.kind === "missing") {
        hitAtMidnight.add(item.player);
      }
    } else {
      const participant = item.battle.active.get(item.player);
      if (participant !== undefined) {
        participant.damage.push(item.missed);
        place(item.player, damageEntry(item.missed, participant.fight));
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

function resultOf(battle: Battle): SettledFight | undefined {
  const { outcome, endedAt } = battle;
  if (outcome === undefined || endedAt === undefined) {
    return;
  }
  const participants: SettledFight["participants"] = {};
  for (const participant of battle.participants) {
    if (participant.joined && participant.end !== undefined) {
      const { player, fighter, hits, damage, end } = participant;
      const { [player.id]: previous } = participants;
      participants[player.id] = {
        joinedAt: previous?.joinedAt ?? fighter.joinedAt,
        hits: [...(previous?.hits ?? []), ...hits],
        damage: [...(previous?.damage ?? []), ...damage],
        outcome: end.outcome ?? previous?.outcome ?? null,
        endedAt: end.at,
        midnight: end.midnight,
      };
    }
  }
  const quest = battle.participants.find(
    ({ fight }) => fight.quest !== null && fight.quest !== undefined,
  )?.fight.quest;
  return { outcome, participants, questName: quest?.name };
}

interface ReplayedFighter extends FighterHistory {
  readonly defeat: Date | undefined;
}

interface ActivityReplay {
  readonly fighters: ReadonlyMap<FighterId, ReplayedFighter>;
  readonly activity: Activity;
  readonly results: ReadonlyMap<FightId, SettledFight>;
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
      id,
      facts: own,
      entries: [],
      watched: new Map(own.tasks.map((task) => [task.key, task])),
      savedHits: new Map(),
      engaged: new Set(),
      health: MAX_HEALTH,
    };
    players.set(id, player);
    for (const event of own.events) {
      if (event.recordedAt >= own.since && event.recordedAt <= own.now) {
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
      }
    }
    for (const fight of own.fights) {
      addFight(pending, battles, player, fight);
    }
  }
  replayTimeline(pending);
  const results = new Map<FightId, SettledFight>();
  const fighters = new Map<FighterId, ReplayedFighter>();
  for (const [id, battle] of battles) {
    for (const { fighter, hits, damage, end } of battle.participants) {
      let defeatedAt: Date | undefined;
      if (end?.outcome === "defeated") {
        defeatedAt = end.at;
      }
      fighters.set(fighter.id, { hits, damage, defeat: defeatedAt });
    }
    const result = resultOf(battle);
    if (result !== undefined) {
      results.set(id, result);
    }
  }
  const player = players.get(user);
  if (player === undefined) {
    throw new Error("Missing activity facts for the reader");
  }
  return { activity: activityOf(player, battles, results), fighters, results };
}

// The day of the log an entry belongs to. Damage lands at the midnight that
// ends its period, so it closes the day before.
function dayOf(entry: ActivityEntry, timeZone: string): LocalDate {
  if (
    entry.kind === "missing" ||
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
): readonly AtStake[] {
  if (fight === undefined) {
    return [];
  }
  const { monster } = fight;
  const grouped = new Map<QuestId, { quest: QuestRef; tasks: string[] }>();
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
      group.tasks.push(task.text);
      grouped.set(task.quest.id, group);
    }
  }
  return [...grouped.values()].map(({ quest, tasks: due }) => ({
    quest,
    fightId: fight.id,
    tasks: due,
    health: -monster.attack * due.length,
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

// The user's health and Activity Log from the facts.
function activityOf(
  player: Player,
  battles: ReadonlyMap<FightId, Battle>,
  results: ReadonlyMap<FightId, SettledFight>,
): Activity {
  const { facts, entries } = player;
  const { now, timeZone } = facts;
  let fight: FightInProgress | undefined;
  let result: SettledFight | undefined;
  let expiredFight: Monster | undefined;
  const expiredQuestFights = new Map<QuestId, Monster>();
  const questFights: QuestFight[] = [];
  const questFightTasks = new Map<QuestId, number>();
  const homeTasks = facts.tasks.filter((task) => task.active !== false);
  let homeFightTasks = 0;
  for (const task of facts.tasks) {
    if (task.cadence !== undefined || !task.done) {
      if (task.active !== false) {
        homeFightTasks += 1;
      }
      questFightTasks.set(
        task.quest.id,
        (questFightTasks.get(task.quest.id) ?? 0) + 1,
      );
    }
  }
  const atStake: AtStake[] = [];
  for (const record of facts.fights) {
    const battle = battles.get(record.id);
    const outcome = record.settled ?? results.get(record.id);
    const { [player.id]: participant } = outcome?.participants ?? {};
    if (record.fighters.length > 0 || participant !== undefined) {
      expiredFight = undefined;
      if (participant?.outcome === "expired") {
        expiredFight = record.monster;
      }
    }
    if (record.quest !== undefined && record.quest !== null) {
      expiredQuestFights.delete(record.quest.id);
      if (outcome?.outcome === "expired") {
        expiredQuestFights.set(record.quest.id, record.monster);
      }
    }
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
          hitPointsLeft: monster.hitPoints - battle.hits,
          deadline,
          fighters: fighterNames(battle, player),
          defeated: battle.participants.some(
            (each) =>
              each.player === player && each.end?.outcome === "defeated",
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
              homeTasks.filter((task) => inScope(record, task)),
              now,
              fight,
            ),
          );
        }
      } else if (quest === undefined) {
        result = results.get(id);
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
    todayBegan: startOfDate(today, timeZone),
    days,
    atStake,
    experience: experienceNow,
    bestiary: bestiaryOf(slayings, experienceNow.circle, timeZone),
    fight,
    result,
    expiredFight,
    expiredQuestFights,
    questFights,
    questFightTasks,
    homeFightTasks,
  };
}

// The names of the tasks some entries name, each once, in order.
function taskNames(entries: readonly ActivityEntry[]): readonly string[] {
  const names = entries.flatMap((entry) => {
    if (entry.kind === "missing") {
      return entry.tasks;
    }
    if (
      (entry.kind === "checking-off" || entry.kind === "healing") &&
      entry.task !== undefined
    ) {
      return [entry.task];
    }
    return [];
  });
  return [...new Set(names)];
}

// Today's damage, from periods that ended since today began, and today's
// healing, from recurring check-offs made today.
function todayTotals(activity: Activity): TodayTotals {
  const { today } = activity;
  const began = activity.todayBegan.getTime();
  // Newest day first, as the log lists them.
  const recent = activity.days
    .filter((day) => day.date >= addDays(today, -1))
    .map(({ date, entries }) => ({
      date,
      entries: entries.filter((entry) => entry.at.getTime() >= began),
    }));
  const damageDays = recent.filter(({ entries }) =>
    entries.some((entry) => entry.kind === "missing"),
  );
  const counted = recent.flatMap((day) => day.entries);
  const damage = counted.filter((entry) => entry.kind === "missing");
  const healing = counted.filter((entry) => entry.health > 0);
  return {
    damage: {
      amount: damage.reduce((sum, each) => sum - each.health, 0),
      tasks: taskNames(damage),
      monsters: [...new Set(damage.map(({ monster }) => monster.name))],
      day: damageDays.at(0)?.date ?? today,
    },
    healing: {
      amount: healing.reduce((sum, each) => sum + each.health, 0),
      tasks: taskNames(healing),
      day: today,
    },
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
  RecordedEvent,
  Standing,
  TodayTotals,
  WatchedTask,
};
export { HEALING, MAX_HEALTH, replayActivity, todayTotals };
