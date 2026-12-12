"use client";

import { ArrowRight, Feather } from "lucide-react";
import Link from "next/link";
import {
  type JSX,
  type ReactNode,
  type RefObject,
  use,
  useCallback,
  useId,
  useRef,
  useState,
} from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { MONSTER_NAME_CLASSES } from "@/components/fight-classes.ts";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import { MonsterArt } from "@/components/monster-art.tsx";
import { MONSTER_INK } from "@/components/monster-art-classes.ts";
import {
  MonsterAttackStat,
  MonsterAttacks,
  MonsterBadge,
} from "@/components/monster-details.tsx";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { HealthChange } from "@/components/ui/health-change.tsx";
import { HealthMeter } from "@/components/ui/health-meter.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { ProgressBar } from "@/components/ui/progress-bar.tsx";
import {
  VitalLabel,
  VitalRows,
  VitalValue,
} from "@/components/ui/vital-rows.tsx";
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

const FIGHT_LABEL =
  "mb-0.5 font-body text-muted text-xs uppercase tracking-wider";
const FIGHT_LINE = "area-fight-line font-heading text-muted text-sm italic";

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
    <dl className="area-fight-stats [&_dd]:wrap-anywhere mt-2 grid min-w-0 grid-cols-fight-stats gap-x-2 text-sm [&>div]:col-span-full [&>div]:grid [&>div]:grid-cols-subgrid [&>div]:py-0.5 [&_dd]:min-w-0 [&_dt]:whitespace-nowrap [&_dt]:font-semibold [&_dt]:text-muted">
      <div>
        <dt>{weaknessLabel}</dt>
        <dd>{FIGHTS_COPY.hitByWork(monster)}</dd>
      </div>
      <MonsterAttackStat monster={monster} />
    </dl>
  );
}

const TODAY_PROGRESS =
  "mb-2 flex flex-col gap-1 border-line border-t border-dashed pt-2 text-sm [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-x-2";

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
        <div className={TODAY_PROGRESS}>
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
          <ProgressBar
            className="h-1.5"
            aria-label={FIGHTS_COPY.wordsToday(wordsToday, wordShortfall.goal)}
            max={wordShortfall.goal}
            value={Math.min(wordsToday, wordShortfall.goal)}
          />
        </div>
      )}
      {bite > 0 && (
        <div className={TODAY_PROGRESS}>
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
              <ProgressBar
                className="h-1.5"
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
      className="area-fight-progress flex flex-wrap gap-x-3 text-sm"
    >
      {experience > 0 && (
        <HealthChange as="li" kind="experience">
          {FIGHTS_COPY.experienceGained(experience)}
        </HealthChange>
      )}
      {health < 0 && (
        <HealthChange as="li" kind="damage">
          {FIGHTS_COPY.healthLost(-health)}
        </HealthChange>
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
    <p className={FIGHT_LINE}>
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
    <VitalRows compact={true}>
      <VitalLabel compact={true}>
        {countsWords && (
          <Feather aria-hidden="true" className="size-4 shrink-0 text-health" />
        )}
        {!countsWords && <Icon className="text-health" name="heart" />}
        {FIGHTS_COPY.remainingLabel(monster)}
      </VitalLabel>
      <HealthMeter
        aria-label={FIGHTS_COPY.meter(monster)}
        max={total}
        min={0}
        value={left}
      />
      <VitalValue>
        <strong className="text-health">{formatAmount(left)}</strong>{" "}
        <span className="text-muted">{FIGHTS_COPY.outOf(total)}</span>
      </VitalValue>
    </VitalRows>
  );
}

interface FightCardProps {
  readonly view: FightView;
  readonly quest?: QuestId | undefined;
  readonly onHome?: boolean;
}

function FightScope({
  here,
  hasResult,
  work,
  blockers,
}: Pick<FightView, "work" | "blockers"> & {
  readonly hasResult: boolean;
  readonly here: string | undefined;
}): JSX.Element {
  return (
    <>
      {!hasResult && blockers.length > 0 && (
        <p className="mt-1 mb-2.5 text-sm">{FIGHTS_COPY.emptyQuestFight}</p>
      )}
      {blockers.length > 0 && <FightBlockers blockers={blockers} here={here} />}
      {blockers.length === 0 && !hasResult && (
        <p className="mt-1 mb-2.5 text-sm">{FIGHTS_COPY.scopePreview(work)}</p>
      )}
    </>
  );
}

function CurrentFightDetails({
  onHome,
  here,
  fight,
  atStake,
  blockers,
}: Pick<FightView, "atStake" | "blockers"> & {
  readonly fight: FightInProgress;
  readonly onHome: boolean;
  readonly here: string | undefined;
}): JSX.Element {
  const { monster, participating } = fight;
  return (
    <>
      {fight.quest !== undefined && (
        <p className="wrap-anywhere mb-2 text-muted text-sm">
          {FIGHTS_COPY.fighters(fight.fighters)}
        </p>
      )}
      {onHome === false && participating === true && (
        <FightToday atStake={atStake} fight={fight} />
      )}
      {onHome === false && (
        <p className="mt-2 text-muted text-sm">
          {FIGHTS_COPY.hitBySentence(monster)}
        </p>
      )}
      {!participating && fight.defeated && (
        <p className="mt-1 mb-2.5 text-sm">
          {FIGHTS_COPY.defeated(monster.name)}
        </p>
      )}
      {!participating && blockers.length > 0 && (
        <FightBlockers blockers={blockers} here={here} />
      )}
    </>
  );
}

function FightPortrait({
  monster,
  onHome,
  showStatSheet,
  result,
  canFlee,
  busy,
  flee,
}: {
  readonly monster: Monster | undefined;
  readonly onHome: boolean;
  readonly showStatSheet: boolean;
  readonly result: boolean;
  readonly canFlee: boolean;
  readonly busy: boolean;
  readonly flee: () => void;
}): JSX.Element | null {
  if (monster === undefined) {
    return null;
  }
  let figureLayout = "area-fight-portrait w-fight-portrait";
  let portraitStyle =
    "aspect-square rounded-box border border-line bg-background";
  if (showStatSheet) {
    figureLayout = "w-fight-illustration";
    portraitStyle = `min-h-16 flex-1 ${MONSTER_INK}`;
  } else if (result) {
    portraitStyle += " text-muted";
    if (onHome === true) {
      figureLayout += " max-w-18";
    }
  } else {
    portraitStyle += " text-foreground";
  }
  return (
    <div className={`flex flex-col ${figureLayout}`}>
      <div
        className={`has-[+button]:border-(length:--action-line-width) relative w-full p-2.5 has-[+button]:rounded-t-action has-[+button]:rounded-b-none has-[+button]:border-line ${portraitStyle}`}
        data-testid="fight-portrait"
      >
        <MonsterArt monster={monster} />
        {onHome === false && <MonsterBadge monster={monster} />}
      </div>
      {canFlee === true && (
        <Button
          className="w-full rounded-t-none border-t-0 px-2 text-sm focus-visible:-outline-offset-2"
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

interface SoloFightActions {
  readonly undoFight: FightId | undefined;
  readonly busy: boolean;
  readonly status: string | undefined;
  readonly problem: string | undefined;
  readonly flee: () => void;
  readonly undo: () => void;
}

function useSoloFightActions(
  fight: FightInProgress | undefined,
  headingRef: RefObject<HTMLHeadingElement | null>,
): SoloFightActions {
  const [undoFight, setUndoFight] = useState<FightId | undefined>(undefined);
  const { start, busy, status, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  const focusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, [headingRef]);
  const flee = useCallback((): void => {
    if (fight === undefined || fight.quest !== undefined) {
      return;
    }
    const { id, monster } = fight;
    focusHeading();
    start(
      { kind: "flee", fight: id },
      {
        keep: () => {
          setUndoFight(id);
        },
        savedStatus: FIGHTS_COPY.fled(monster.name),
      },
    );
  }, [fight, focusHeading, start]);
  const undo = useCallback((): void => {
    if (undoFight === undefined) {
      return;
    }
    focusHeading();
    start(
      { kind: "undo-flee", fight: undoFight },
      {
        keep: () => {
          setUndoFight(undefined);
        },
        status: FIGHTS_COPY.fleeUndone,
      },
    );
  }, [focusHeading, start, undoFight]);
  return { undoFight, busy, status, problem, flee, undo };
}

function FightIdentity({
  id,
  headingRef,
  fight,
  monster,
  result,
  quest,
  onHome,
  showStatSheet,
}: {
  readonly id: string;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly fight: FightInProgress | undefined;
  readonly monster: Monster | undefined;
  readonly result: FightResult | undefined;
  readonly quest: QuestId | undefined;
  readonly onHome: boolean;
  readonly showStatSheet: boolean;
}): JSX.Element {
  const fightQuest = fight?.quest;
  let label: string = FIGHTS_COPY.heading;
  if (result !== undefined) {
    label = FIGHTS_COPY.resultHeading;
  } else if (
    fightQuest !== undefined ||
    (fight === undefined && quest !== undefined)
  ) {
    label = FIGHTS_COPY.questHeading;
  }
  const labelQuest = fightQuest ?? result?.quest;
  let headingClass = FIGHT_LABEL;
  if (monster !== undefined) {
    headingClass = MONSTER_NAME_CLASSES;
    if (showStatSheet) {
      headingClass =
        "wrap-anywhere font-heading font-semibold text-2xl text-primary";
    }
  } else if (onHome === true) {
    headingClass = "sr-only";
  }
  let Heading: "h2" | "h3" = "h2";
  if (onHome === false) {
    Heading = "h3";
  }
  return (
    <div className="area-fight-identity">
      <Heading className={headingClass} id={id} ref={headingRef} tabIndex={-1}>
        {monster?.name ?? label}
      </Heading>
      {monster !== undefined && (
        <p className={FIGHT_LABEL}>
          {label}
          {labelQuest !== undefined && quest !== labelQuest.id && (
            <>
              {FIGHTS_COPY.questLabelSeparator}
              <span className="wrap-anywhere normal-case">
                {labelQuest.name}
              </span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function FightOutcome({
  result,
  questFight,
  onHome,
}: {
  readonly result: FightResult;
  readonly questFight: boolean;
  readonly onHome: boolean;
}): JSX.Element {
  return (
    <>
      <p className="area-fight-action self-start justify-self-end rounded-full border border-current px-2.5 py-0.5 font-heading font-semibold text-muted text-sm group-data-[outcome=defeated]/fight:text-health group-data-[outcome=slaying]/fight:text-experience">
        {FIGHTS_COPY.outcome[result.outcome]}
      </p>
      <ResultLine questFight={questFight} result={result} />
      {(onHome === true || result.yours !== undefined) && (
        <ResultEffects result={result} />
      )}
    </>
  );
}

function FightProgress({
  fight,
  onHome,
}: {
  readonly fight: FightInProgress;
  readonly onHome: boolean;
}): JSX.Element {
  return (
    <>
      {fight.monster.line !== "" && (
        <p className={FIGHT_LINE}>{fight.monster.line}</p>
      )}
      <div className="area-fight-progress in-data-[stat-sheet=true]:mt-2">
        <FightHitPoints
          hitPointsLeft={fight.hitPointsLeft}
          monster={fight.monster}
        />
        <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-muted text-sm in-data-[stat-sheet=true]:empty:hidden">
          {onHome === false && <MonsterAttacks monster={fight.monster} />}
          {fight.deadline !== undefined && (
            <FightTimeLeft
              className="basis-full"
              key={fight.id}
              {...fight.deadline}
            />
          )}
        </div>
      </div>
      {onHome === true && <FightStatSheet monster={fight.monster} />}
    </>
  );
}

function FightCardBody({
  quest,
  onHome,
  fight,
  hasResult,
  atStake,
  work,
  blockers,
}: Pick<FightView, "fight" | "atStake" | "work" | "blockers"> & {
  readonly quest: QuestId | undefined;
  readonly onHome: boolean;
  readonly hasResult: boolean;
}): JSX.Element | null {
  let here: string | undefined;
  if (quest !== undefined) {
    here = `/quests/${quest}`;
  }
  if (fight !== undefined) {
    return (
      <CurrentFightDetails
        fight={fight}
        here={here}
        onHome={onHome}
        atStake={atStake}
        blockers={blockers}
      />
    );
  }
  if (onHome && !hasResult) {
    return null;
  }
  return (
    <FightScope
      here={here}
      hasResult={hasResult}
      work={work}
      blockers={blockers}
    />
  );
}

function FightCardActions({
  quest,
  onHome,
  fight,
  hasResult,
  blocked,
  undoFight,
  busy,
  problem,
  status,
  undo,
}: Pick<
  SoloFightActions,
  "busy" | "problem" | "status" | "undo" | "undoFight"
> & {
  readonly quest: QuestId | undefined;
  readonly onHome: boolean;
  readonly fight: FightInProgress | undefined;
  readonly hasResult: boolean;
  readonly blocked: boolean;
}): JSX.Element {
  const canChoose = fight === undefined && !blocked && (!onHome || hasResult);
  const canUndo = fight?.participating !== true && undoFight !== undefined;
  let chooseHref = badlandsHref(quest);
  if (onHome === true) {
    chooseHref = badlandsHref();
  }
  const follow = use(QuestPanelNavigationContext);
  return (
    <>
      {problem !== undefined && <Alert>{problem}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        {canChoose === true && (
          <Button
            asChild={true}
            className="self-start text-sm"
            variant="outline"
          >
            <Link href={chooseHref} onNavigate={follow}>
              {FIGHTS_COPY.choose} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
        <FormStatus
          layout="inline"
          actions={
            canUndo === true && (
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
    </>
  );
}

function FightCardLayout({
  headingId,
  onHome,
  showStatSheet,
  outcome,
  active,
  figure,
  identity,
  children,
}: {
  readonly headingId: string;
  readonly onHome: boolean;
  readonly showStatSheet: boolean;
  readonly outcome: FightResult["outcome"] | undefined;
  readonly active: boolean;
  readonly figure: JSX.Element;
  readonly identity: JSX.Element;
  readonly children: ReactNode;
}): JSX.Element {
  let Surface: typeof Card | "section" = Card;
  let surfaceClass = "@container min-w-0";
  let layout = "";
  let details = "";
  let summary =
    "group/fight data-[active=true]:mb-2.5 data-[active=true]:grid data-[active=true]:grid-fight-summary data-[active=true]:items-center data-[active=true]:gap-x-3 data-[active=true]:gap-y-1.5 @max-fight-summary:data-[active=true]:grid-fight-narrow";
  if (onHome === true) {
    surfaceClass += " p-0";
    details = "min-w-0 p-3.5 has-[>[data-outcome]]:py-2";
  }
  if (showStatSheet) {
    surfaceClass += " overflow-hidden bg-(color:--content-surface)";
    layout = "grid grid-cols-row-leading";
    summary = "group/fight grid grid-fight-sheet items-center gap-x-3";
  }
  if (onHome === false) {
    Surface = "section";
    surfaceClass +=
      " rounded-box border border-line bg-(color:--content-surface) p-3.5";
  }
  return (
    <Surface
      aria-labelledby={headingId}
      className={surfaceClass}
      data-stat-sheet={showStatSheet}
    >
      <NoticeSlot>
        <div className={layout}>
          {showStatSheet === true && figure}
          <div className={details}>
            <div
              className={summary}
              data-active={active}
              data-outcome={outcome}
            >
              {!showStatSheet && figure}
              {identity}
            </div>
            {children}
          </div>
        </div>
      </NoticeSlot>
    </Surface>
  );
}

function FightCardContents({
  view: { fight, result, work, atStake, blockers },
  quest,
  onHome = false,
}: FightCardProps): JSX.Element | null {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  let shown = result;
  if (fight !== undefined) {
    shown = undefined;
  }
  const fightQuest = fight?.quest;
  const { undoFight, busy, status, problem, flee, undo } = useSoloFightActions(
    fight,
    headingRef,
  );
  if (
    onHome === true &&
    fight === undefined &&
    shown === undefined &&
    status === undefined &&
    problem === undefined
  ) {
    return null;
  }
  const monster = fight?.monster ?? shown?.monster;
  const showStatSheet = onHome === true && fight !== undefined;
  const figure = (
    <FightPortrait
      monster={monster}
      onHome={onHome}
      showStatSheet={showStatSheet}
      result={shown !== undefined}
      canFlee={fight?.participating === true && fightQuest === undefined}
      busy={busy}
      flee={flee}
    />
  );
  return (
    <FightCardLayout
      headingId={headingId}
      onHome={onHome}
      showStatSheet={showStatSheet}
      outcome={shown?.outcome}
      active={monster !== undefined}
      figure={figure}
      identity={
        <>
          <FightIdentity
            id={headingId}
            headingRef={headingRef}
            fight={fight}
            monster={monster}
            result={shown}
            quest={quest}
            onHome={onHome}
            showStatSheet={showStatSheet}
          />
          {shown !== undefined && (
            <FightOutcome
              result={shown}
              questFight={quest !== undefined}
              onHome={onHome}
            />
          )}
          {fight !== undefined && (
            <FightProgress fight={fight} onHome={onHome} />
          )}
        </>
      }
    >
      <FightCardBody
        fight={fight}
        hasResult={shown !== undefined}
        quest={quest}
        onHome={onHome}
        atStake={atStake}
        work={work}
        blockers={blockers}
      />
      <FightCardActions
        fight={fight}
        hasResult={shown !== undefined}
        blocked={blockers.length > 0}
        undoFight={undoFight}
        quest={quest}
        onHome={onHome}
        busy={busy}
        problem={problem}
        status={status}
        undo={undo}
      />
    </FightCardLayout>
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
