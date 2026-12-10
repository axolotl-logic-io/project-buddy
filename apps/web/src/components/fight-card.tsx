"use client";

import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type JSX, use, useCallback, useId, useRef, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import {
  MonsterArt,
  MonsterAttacks,
  MonsterBadge,
} from "@/components/monster-details.tsx";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { FightId, FightInProgress } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { badlandsHref, type FightView } from "@/fights/fight-view.ts";
import type {
  AtStake,
  FightResult,
  MissedStake,
  NightlyAttack,
} from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

// A recurring task at stake, as a link to the task list that holds it.
interface StakeLink {
  readonly key: string;
  readonly text: string;
  readonly href: Route;
}

// Tonight's damage at stake in the fight: each task not done yet, linked
// to its task list, and the health they will cost at midnight.
function MissedTasks({
  atStake,
  compact,
}: {
  readonly atStake: readonly MissedStake[];
  readonly compact: boolean;
}): JSX.Element {
  const follow = use(QuestPanelNavigationContext);
  const links = new Map<string, StakeLink>();
  for (const { quest, tasks } of atStake) {
    for (const { text, list } of tasks) {
      const key = `${list}:${text}`;
      links.set(key, {
        key,
        text,
        href: `/quests/${quest.id}?section=${list}`,
      });
    }
  }
  const names = [...links.values()];
  const amount = atStake.reduce((sum, entry) => sum - entry.health, 0);
  const damage = (
    <b className="fight-stake-damage">{FIGHTS_COPY.healthAtStake(amount)}</b>
  );
  const tasks = names.map(({ key, text, href }, index) => {
    let separator = "";
    if (index > 0) {
      separator = FIGHTS_COPY.comma;
      if (index === names.length - 1) {
        separator = FIGHTS_COPY.and;
      }
    }
    return (
      <span key={key}>
        {separator}
        <Link
          className="fight-stake-task text-link"
          href={href}
          onNavigate={follow}
        >
          {text}
        </Link>
      </span>
    );
  });
  if (compact === true) {
    return (
      <p className="fight-stake-summary">
        {damage}{" "}
        <span>
          {FIGHTS_COPY.ifUnchecked}
          {tasks}
        </span>
      </p>
    );
  }
  return (
    <p className="fight-stake">
      {FIGHTS_COPY.tonight}
      {tasks}
      {FIGHTS_COPY.stake}
      {damage}
      {FIGHTS_COPY.atMidnight}
    </p>
  );
}

function NightlyStake({
  attack,
  compact,
}: {
  readonly attack: NightlyAttack;
  readonly compact: boolean;
}): JSX.Element {
  const damage = (
    <b className="fight-stake-damage">
      {FIGHTS_COPY.healthAtStake(-attack.health)}
    </b>
  );
  if (compact === true) {
    let reason: string = FIGHTS_COPY.fixedBite;
    if (attack.kind === "word-shortfall") {
      reason = FIGHTS_COPY.wordsStillShort(attack.goal - attack.words);
    }
    return (
      <p className="fight-stake-summary">
        {damage} <span>{reason}</span>
      </p>
    );
  }
  let lead: string = FIGHTS_COPY.biteTonight;
  let trail: string = FIGHTS_COPY.biteRegardless;
  if (attack.kind === "word-shortfall") {
    lead = FIGHTS_COPY.shortTonight(attack.goal - attack.words);
    trail = FIGHTS_COPY.atMidnight;
  }
  return (
    <p className="fight-stake">
      {FIGHTS_COPY.tonight}
      {lead}
      {damage}
      {trail}
    </p>
  );
}

function FightTonight({
  atStake,
  compact = false,
}: {
  readonly atStake: readonly AtStake[];
  readonly compact?: boolean;
}): JSX.Element {
  const missed = atStake.filter((entry) => entry.kind === "missing");
  const nightly = atStake.filter((entry) => entry.kind !== "missing");
  let emptyClass = "fight-stake";
  if (compact === true) {
    emptyClass = "fight-stake-summary";
  }
  return (
    <>
      {missed.length > 0 && <MissedTasks atStake={missed} compact={compact} />}
      {nightly.map((attack) => (
        <NightlyStake attack={attack} compact={compact} key={attack.kind} />
      ))}
      {atStake.length === 0 && (
        <p className={emptyClass}>{FIGHTS_COPY.noStake}</p>
      )}
    </>
  );
}

function FightStatSheet({
  fight: { monster, participating },
  atStake,
}: {
  readonly fight: FightInProgress;
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  let weaknessLabel: string = FIGHTS_COPY.weakAgainstLabel;
  if (monster.weakness === undefined) {
    weaknessLabel = FIGHTS_COPY.hitByLabel;
  }
  return (
    <dl className="fight-stat-sheet">
      <div>
        <dt>{weaknessLabel}</dt>
        <dd>{FIGHTS_COPY.hitByWork(monster)}</dd>
      </div>
      <div>
        <dt>{FIGHTS_COPY.attackLabel}</dt>
        <dd>
          {FIGHTS_COPY.attackRules(monster).map((rule) => (
            <p key={rule}>{rule}</p>
          ))}
        </dd>
      </div>
      {participating === true && (
        <div className="fight-tonight">
          <dt>{FIGHTS_COPY.tonightLabel}</dt>
          <dd>
            <FightTonight atStake={atStake} compact={true} />
          </dd>
        </div>
      )}
    </dl>
  );
}

function FightToday({
  fight,
  atStake,
}: {
  readonly fight: FightInProgress;
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  const { monster, wordsToday, checkOffsToday, healingToday } = fight;
  const { wordShortfall, bite } = monster;
  const biteTonight = atStake.some((entry) => entry.kind === "bite");
  return (
    <>
      {wordShortfall !== undefined && (
        <div className="fight-today">
          <div>
            <span>
              {FIGHTS_COPY.today}
              <b>{FIGHTS_COPY.wordsToday(wordsToday, wordShortfall.goal)}</b>
            </span>
            <span className="text-muted">
              {wordsToday < wordShortfall.goal &&
                FIGHTS_COPY.wordsToGo(wordShortfall.goal - wordsToday)}
              {wordsToday >= wordShortfall.goal && FIGHTS_COPY.wordGoalMet}
            </span>
          </div>
          <progress
            aria-label={FIGHTS_COPY.wordsToday(wordsToday, wordShortfall.goal)}
            max={wordShortfall.goal}
            value={Math.min(wordsToday, wordShortfall.goal)}
          />
        </div>
      )}
      {bite > 0 && (
        <div className="fight-today">
          <div>
            <span>
              {FIGHTS_COPY.today}
              <b>{FIGHTS_COPY.checkOffs(checkOffsToday)}</b>
            </span>
            <span className="text-heal">
              {FIGHTS_COPY.healthGained(healingToday)}
            </span>
          </div>
          {biteTonight && (
            <>
              <progress
                aria-label={FIGHTS_COPY.bitePace(
                  Math.max(0, bite - healingToday),
                )}
                max={bite}
                value={Math.min(healingToday, bite)}
              />
              <small className="text-muted">
                {FIGHTS_COPY.bitePace(Math.max(0, bite - healingToday))}
              </small>
            </>
          )}
        </div>
      )}
      <FightTonight atStake={atStake} />
    </>
  );
}

// What the end of a fight did to the reader: the experience a Slaying gave
// and the damage the fight's missed periods did.
function ResultEffects({
  result: { experience, health },
}: {
  readonly result: FightResult;
}): JSX.Element {
  if (experience === 0 && health === 0) {
    return <p className="fight-effects">{FIGHTS_COPY.noEffects}</p>;
  }
  return (
    <ul aria-label={FIGHTS_COPY.effects} className="fight-effects">
      {experience > 0 && (
        <li className="health-change" data-kind="experience">
          {FIGHTS_COPY.experienceGained(experience)}
        </li>
      )}
      {health < 0 && (
        <li className="health-change" data-kind="damage">
          {FIGHTS_COPY.healthLost(-health)}
        </li>
      )}
    </ul>
  );
}

// The last fight's result, in the card's place for the monster: how it
// ended, and on a quest's card how it ended for the reader when that
// differs.
function ResultLine({
  result,
  questFight,
}: {
  readonly result: FightResult;
  readonly questFight: boolean;
}): JSX.Element {
  const { monster, outcome, yours } = result;
  let yoursLine = "";
  if (questFight && yours !== undefined && yours !== outcome) {
    yoursLine = FIGHTS_COPY.yourOutcome(yours, monster.name);
  }
  return (
    <p className="fight-line fight-result-line">
      {FIGHTS_COPY.result(outcome, monster.name, questFight)}
      {yoursLine !== "" && <> {yoursLine}</>}
    </p>
  );
}

// The Fight card, on Home or in a quest's panel: the fight in progress, or
// the last one's result with what to do next. Without a fight or a result,
// Home shows no card.
function FightCard({
  view: { fight, result, work, atStake, blockers },
  quest,
  onHome = false,
}: {
  readonly view: FightView;
  readonly quest?: QuestId | undefined;
  readonly onHome?: boolean;
}): JSX.Element | null {
  const follow = use(QuestPanelNavigationContext);
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [undoFight, setUndoFight] = useState<
    | {
        readonly id: FightId;
        readonly quest: QuestId | undefined;
      }
    | undefined
  >(undefined);
  const { start, busy, status, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  let shown = result;
  if (fight !== undefined) {
    shown = undefined;
  }
  let label: string = FIGHTS_COPY.heading;
  const fightQuest = fight?.quest;
  if (shown !== undefined) {
    label = FIGHTS_COPY.resultHeading;
  } else if (
    fightQuest !== undefined ||
    (fight === undefined && quest !== undefined)
  ) {
    label = FIGHTS_COPY.questHeading;
  }
  const focusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const flee = useCallback((): void => {
    if (fight === undefined) {
      return;
    }
    const { id, monster } = fight;
    const scope = fight.quest?.id;
    focusHeading();
    start(
      { kind: "flee", fight: id, quest: scope },
      {
        keep: () => {
          setUndoFight({ id, quest: scope });
        },
        savedStatus: FIGHTS_COPY.fled(monster.name),
      },
    );
  }, [fight, focusHeading, start]);
  const join = useCallback((): void => {
    if (fight?.quest === undefined) {
      return;
    }
    focusHeading();
    start(
      { kind: "join", fight: fight.id, quest: fight.quest.id },
      { status: FIGHTS_COPY.joined(fight.monster.name) },
    );
  }, [fight, focusHeading, start]);
  const undo = useCallback((): void => {
    if (undoFight === undefined) {
      return;
    }
    focusHeading();
    start(
      { kind: "undo-flee", fight: undoFight.id, quest: undoFight.quest },
      {
        keep: () => {
          setUndoFight(undefined);
        },
        status: FIGHTS_COPY.fleeUndone,
      },
    );
  }, [focusHeading, start, undoFight]);
  if (
    onHome === true &&
    fight === undefined &&
    shown === undefined &&
    status === undefined &&
    problem === undefined
  ) {
    return null;
  }
  let here: string | undefined;
  if (quest !== undefined) {
    here = `/quests/${quest}`;
  }
  let body: JSX.Element | undefined;
  if (fight === undefined && (onHome === false || shown !== undefined)) {
    body = (
      <>
        {shown === undefined && blockers.length > 0 && (
          <p className="fight-empty">{FIGHTS_COPY.emptyQuestFight}</p>
        )}
        {blockers.length > 0 && (
          <FightBlockers blockers={blockers} here={here} />
        )}
        {blockers.length === 0 && shown === undefined && (
          <p className="fight-empty">{FIGHTS_COPY.scopePreview(work)}</p>
        )}
      </>
    );
  }
  if (fight !== undefined) {
    const { monster, participating } = fight;
    body = (
      <>
        {fightQuest !== undefined && (
          <p className="fight-fighters">
            {FIGHTS_COPY.fighters(fight.fighters)}
          </p>
        )}
        {onHome === false && participating === true && (
          <FightToday atStake={atStake} fight={fight} />
        )}
        {onHome === false && (
          <p className="fight-rule">{FIGHTS_COPY.hitBySentence(monster)}</p>
        )}
        {!participating && fight.defeated && (
          <p className="fight-empty">{FIGHTS_COPY.defeated(monster.name)}</p>
        )}
        {!participating && blockers.length > 0 && (
          <FightBlockers blockers={blockers} here={here} />
        )}
      </>
    );
  }
  const monster = fight?.monster ?? shown?.monster;
  const labelQuest = fightQuest ?? shown?.quest;
  let headingClass = "fight-label";
  if (monster !== undefined) {
    headingClass = "fight-monster";
  } else if (onHome === true) {
    headingClass = "sr-only";
  }
  let Heading: "h2" | "h3" = "h2";
  let Surface: typeof Card | "section" = Card;
  let surfaceClass = "fight-card";
  if (onHome === false) {
    Heading = "h3";
    Surface = "section";
    surfaceClass = "fight-card fight-card-panel";
  }
  return (
    <Surface aria-labelledby={headingId} className={surfaceClass}>
      <NoticeSlot>
        <div
          className="fight-summary"
          data-active={monster !== undefined}
          data-stat-sheet={onHome === true && fight !== undefined}
          data-outcome={shown?.outcome}
        >
          {monster !== undefined && (
            <div className="fight-portrait">
              <MonsterArt monster={monster} />
              {onHome === false && <MonsterBadge monster={monster} />}
            </div>
          )}
          <div className="fight-identity">
            {monster !== undefined && (
              <p className="fight-label">
                {label}
                {labelQuest !== undefined && quest !== labelQuest.id && (
                  <>
                    {FIGHTS_COPY.questLabelSeparator}
                    <Link
                      className="text-link"
                      href={`/quests/${labelQuest.id}`}
                    >
                      {labelQuest.name}
                    </Link>
                  </>
                )}
              </p>
            )}
            <Heading
              className={headingClass}
              id={headingId}
              ref={headingRef}
              tabIndex={-1}
            >
              {monster?.name ?? label}
            </Heading>
          </div>
          {shown !== undefined && (
            <>
              <p className="fight-outcome">
                {FIGHTS_COPY.outcome[shown.outcome]}
              </p>
              <ResultLine questFight={quest !== undefined} result={shown} />
              <div className="fight-progress">
                {(onHome === true || shown.yours !== undefined) && (
                  <ResultEffects result={shown} />
                )}
              </div>
            </>
          )}
          {fight !== undefined && (
            <>
              {fight.participating === true && (
                <Button
                  className="fight-action"
                  disabled={busy}
                  onClick={flee}
                  variant="secondary"
                >
                  {FIGHTS_COPY.flee}
                </Button>
              )}
              {!fight.participating && (
                <Button
                  className="fight-action"
                  disabled={busy || blockers.length > 0}
                  onClick={join}
                  variant="secondary"
                >
                  {FIGHTS_COPY.join}
                </Button>
              )}
              {fight.monster.line !== "" && (
                <p className="fight-line">{fight.monster.line}</p>
              )}
              <div className="fight-progress">
                <meter
                  aria-label={FIGHTS_COPY.meter(fight.monster)}
                  className="fight-meter"
                  max={FIGHTS_COPY.points(
                    fight.monster,
                    fight.monster.hitPoints,
                  )}
                  min={0}
                  value={FIGHTS_COPY.points(fight.monster, fight.hitPointsLeft)}
                />
                {onHome === true && (
                  <div className="fight-remaining">
                    <span>{FIGHTS_COPY.remainingLabel(fight.monster)}</span>
                    <b>
                      {FIGHTS_COPY.remainingCount(
                        fight.monster,
                        fight.hitPointsLeft,
                      )}
                    </b>
                  </div>
                )}
                <div className="fight-meta">
                  {onHome === false && (
                    <>
                      <span className="fight-damage">
                        {FIGHTS_COPY.remaining(
                          fight.monster,
                          fight.hitPointsLeft,
                        )}
                      </span>
                      <MonsterAttacks monster={fight.monster} />
                    </>
                  )}
                  {fight.deadline !== undefined && (
                    <FightTimeLeft key={fight.id} {...fight.deadline} />
                  )}
                </div>
              </div>
              {onHome === true && (
                <FightStatSheet fight={fight} atStake={atStake} />
              )}
            </>
          )}
        </div>
        {body}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <div className="fight-next">
          {fight === undefined &&
            (onHome === false || shown !== undefined) &&
            blockers.length === 0 && (
              <Button asChild={true} className="self-start" variant="secondary">
                <Link href={badlandsHref(quest)} onNavigate={follow}>
                  {FIGHTS_COPY.choose} <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          <FormStatus
            actions={
              fight?.participating !== true &&
              undoFight !== undefined && (
                <Button disabled={busy} onClick={undo} variant="secondary">
                  {LISTS_COPY.undo}
                </Button>
              )
            }
          >
            {status}
          </FormStatus>
        </div>
      </NoticeSlot>
    </Surface>
  );
}

export { FightCard };
