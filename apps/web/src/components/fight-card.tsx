"use client";

import { ArrowRight, Feather } from "lucide-react";
import Link from "next/link";
import { type JSX, use, useCallback, useId, useRef, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import {
  MonsterArt,
  MonsterAttackStat,
  MonsterAttacks,
  MonsterBadge,
} from "@/components/monster-details.tsx";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { FightId, FightInProgress } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { badlandsHref, type FightView } from "@/fights/fight-view.ts";
import type { Monster } from "@/fights/monsters.ts";
import type { AtStake, FightResult } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import { formatAmount } from "@/ui/copy/count.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

function FightStatSheet({
  monster,
}: {
  readonly monster: Monster;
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
      <MonsterAttackStat monster={monster} />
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
    </>
  );
}

// What the end of a fight did to the reader: the experience a Slaying gave
// and the damage the fight's missed periods did.
function ResultEffects({
  result: { experience, health },
}: {
  readonly result: FightResult;
}): JSX.Element | null {
  if (experience <= 0 && health >= 0) {
    return null;
  }
  return (
    <ul
      aria-label={FIGHTS_COPY.effects}
      className="fight-progress fight-effects"
    >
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

function FightHitPoints({
  monster,
  hitPointsLeft,
}: Pick<FightInProgress, "monster" | "hitPointsLeft">): JSX.Element {
  const left = FIGHTS_COPY.points(monster, hitPointsLeft);
  const total = FIGHTS_COPY.points(monster, monster.hitPoints);
  const countsWords = FIGHTS_COPY.countsWords(monster);
  return (
    <div className="vitals">
      <span className="vital-label">
        {countsWords && (
          <Feather aria-hidden="true" className="size-4 shrink-0 text-health" />
        )}
        {!countsWords && <Icon className="text-health" name="heart" />}
        {FIGHTS_COPY.remainingLabel(monster)}
      </span>
      <meter
        aria-label={FIGHTS_COPY.meter(monster)}
        className="health-bar"
        max={total}
        min={0}
        value={left}
      />
      <span className="vital-value">
        <strong className="text-health">{formatAmount(left)}</strong>{" "}
        <span className="text-muted">{FIGHTS_COPY.outOf(total)}</span>
      </span>
    </div>
  );
}

interface FightCardProps {
  readonly view: FightView;
  readonly quest?: QuestId | undefined;
  readonly onHome?: boolean;
}

function FightCardContents({
  view: { fight, result, work, atStake, blockers },
  quest,
  onHome = false,
}: FightCardProps): JSX.Element | null {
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
  const showStatSheet = onHome === true && fight !== undefined;
  let figure: JSX.Element | undefined;
  if (monster !== undefined) {
    figure = (
      <div className="fight-figure">
        <div className="fight-portrait" data-testid="fight-portrait">
          <MonsterArt monster={monster} />
          {onHome === false && <MonsterBadge monster={monster} />}
        </div>
        {fight?.participating === true && (
          <Button
            className="fight-flee text-sm"
            disabled={busy}
            onClick={flee}
            variant="outline"
          >
            {FIGHTS_COPY.flee}
          </Button>
        )}
      </div>
    );
  }
  const labelQuest = fightQuest ?? shown?.quest;
  let headingClass = "fight-label";
  if (monster !== undefined) {
    headingClass = "fight-monster";
  } else if (onHome === true) {
    headingClass = "sr-only";
  }
  let Heading: "h2" | "h3" = "h2";
  let Surface: typeof Card | "section" = Card;
  let surfaceClass = "fight-card fight-card-home";
  if (onHome === false) {
    Heading = "h3";
    Surface = "section";
    surfaceClass = "fight-card fight-card-panel";
  }
  return (
    <Surface
      aria-labelledby={headingId}
      className={surfaceClass}
      data-stat-sheet={showStatSheet}
    >
      <NoticeSlot>
        <div className="fight-layout">
          {showStatSheet === true && figure}
          <div className="fight-details">
            <div
              className="fight-summary"
              data-active={monster !== undefined}
              data-outcome={shown?.outcome}
            >
              {!showStatSheet && figure}
              <div className="fight-identity">
                <Heading
                  className={headingClass}
                  id={headingId}
                  ref={headingRef}
                  tabIndex={-1}
                >
                  {monster?.name ?? label}
                </Heading>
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
              </div>
              {shown !== undefined && (
                <>
                  <p className="fight-outcome">
                    {FIGHTS_COPY.outcome[shown.outcome]}
                  </p>
                  <ResultLine questFight={quest !== undefined} result={shown} />
                  {(onHome === true || shown.yours !== undefined) && (
                    <ResultEffects result={shown} />
                  )}
                </>
              )}
              {fight !== undefined && (
                <>
                  {!fight.participating && (
                    <Button
                      className="fight-action text-sm"
                      disabled={busy || blockers.length > 0}
                      onClick={join}
                      variant="outline"
                    >
                      {FIGHTS_COPY.join}
                    </Button>
                  )}
                  {fight.monster.line !== "" && (
                    <p className="fight-line">{fight.monster.line}</p>
                  )}
                  <div className="fight-progress">
                    <FightHitPoints
                      hitPointsLeft={fight.hitPointsLeft}
                      monster={fight.monster}
                    />
                    <div className="fight-meta">
                      {onHome === false && (
                        <MonsterAttacks monster={fight.monster} />
                      )}
                      {fight.deadline !== undefined && (
                        <FightTimeLeft key={fight.id} {...fight.deadline} />
                      )}
                    </div>
                  </div>
                  {onHome === true && (
                    <FightStatSheet monster={fight.monster} />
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
                  <Button
                    asChild={true}
                    className="self-start text-sm"
                    variant="outline"
                  >
                    <Link href={badlandsHref(quest)} onNavigate={follow}>
                      {FIGHTS_COPY.choose} <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              <FormStatus
                layout="inline"
                actions={
                  fight?.participating !== true &&
                  undoFight !== undefined && (
                    <Button
                      className="text-sm"
                      disabled={busy}
                      onClick={undo}
                      variant="outline"
                    >
                      {LISTS_COPY.undo}
                    </Button>
                  )
                }
              >
                {status}
              </FormStatus>
            </div>
          </div>
        </div>
      </NoticeSlot>
    </Surface>
  );
}

// Share action feedback and Undo between a fight and its result. A different
// fight gets fresh state even when the card stays on the same page.
function FightCard(props: FightCardProps): JSX.Element {
  const {
    view: { fight, result },
    quest,
  } = props;
  return (
    <FightCardContents key={fight?.id ?? result?.fightId ?? quest} {...props} />
  );
}

export { FightCard };
