"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import {
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Attack } from "@/components/monster-details.tsx";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { FightId, QuestFight } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { badlandsHref, type FightView } from "@/fights/fight-view.ts";
import type { AtStake } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const NO_QUEST_FIGHTS: readonly QuestFight[] = [];

function Stake({
  atStake,
}: {
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  if (atStake.length === 0) {
    return <p className="fight-stake">{FIGHTS_COPY.noStake}</p>;
  }
  const tasks = atStake.flatMap((entry) => entry.tasks);
  const names = [...new Set(tasks)];
  const amount = atStake.reduce((sum, entry) => sum - entry.health, 0);
  return (
    <p className="fight-stake">
      {FIGHTS_COPY.tonight}
      {names.map((task, index) => {
        let separator = "";
        if (index > 0) {
          separator = FIGHTS_COPY.comma;
          if (index === names.length - 1) {
            separator = FIGHTS_COPY.and;
          }
        }
        return (
          <span key={task}>
            {separator}
            <b>{task}</b>
          </span>
        );
      })}
      {FIGHTS_COPY.stake}
      <b className="fight-stake-damage">{FIGHTS_COPY.healthAtStake(amount)}</b>
      {FIGHTS_COPY.atMidnight}
    </p>
  );
}

function QuestFights({
  fights,
}: {
  readonly fights: readonly QuestFight[];
}): JSX.Element | null {
  if (fights.length === 0) {
    return null;
  }
  return (
    <ul aria-label={FIGHTS_COPY.questFights} className="fight-quest-list">
      {fights.map(({ quest, monster, hitPointsLeft }) => (
        <li key={quest.id}>
          <Link className="text-link" href={`/quests/${quest.id}`}>
            {quest.name}
          </Link>
          <span>
            {FIGHTS_COPY.questSummary(
              monster.name,
              hitPointsLeft,
              monster.hitPoints,
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function FightCard({
  view: { fight, recurringTasks, atStake, participating, reasons },
  quest,
  questFights = NO_QUEST_FIGHTS,
  introduction,
  focusFight,
  onHome = false,
}: {
  readonly view: FightView;
  readonly quest?: QuestId | undefined;
  readonly questFights?: readonly QuestFight[];
  readonly introduction?: ReactNode;
  readonly focusFight?: boolean;
  readonly onHome?: boolean;
}): JSX.Element | null {
  const follow = use(QuestPanelNavigationContext);
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [undoFight, setUndoFight] = useState<FightId>();
  const { start, busy, status, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  let label: string = FIGHTS_COPY.heading;
  if (quest !== undefined) {
    label = FIGHTS_COPY.questHeading;
  }
  const focusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const fightId = fight?.id;
  const focusedNewFightRef = useRef(false);
  useEffect(() => {
    if (
      focusFight === true &&
      fightId !== undefined &&
      !focusedNewFightRef.current
    ) {
      focusedNewFightRef.current = true;
      focusHeading();
    }
  }, [fightId, focusFight, focusHeading]);
  const flee = useCallback((): void => {
    if (fight === undefined) {
      return;
    }
    const { id, monster } = fight;
    focusHeading();
    start(
      { kind: "flee", fight: id, quest },
      {
        keep: () => {
          setUndoFight(id);
        },
        status: FIGHTS_COPY.fled(monster.name),
      },
    );
  }, [fight, focusHeading, quest, start]);
  const undo = useCallback((): void => {
    if (undoFight === undefined) {
      return;
    }
    focusHeading();
    start(
      { kind: "undo-flee", fight: undoFight, quest },
      {
        keep: () => {
          setUndoFight(undefined);
        },
        status: FIGHTS_COPY.fleeUndone,
      },
    );
  }, [focusHeading, quest, start, undoFight]);
  if (
    fight !== undefined &&
    undoFight !== undefined &&
    fight.id !== undoFight
  ) {
    setUndoFight(undefined);
  }
  if (
    onHome === true &&
    fight === undefined &&
    status === undefined &&
    problem === undefined
  ) {
    return null;
  }
  let body = introduction;
  if (introduction === undefined && onHome === false) {
    body = (
      <>
        {reasons.map((reason) => (
          <p className="fight-empty" key={reason}>
            {reason}
          </p>
        ))}
        {reasons.length === 0 && (
          <>
            <p className="fight-empty">
              {FIGHTS_COPY.scopePreview(recurringTasks)}
            </p>
            <Button asChild={true} className="self-start" variant="secondary">
              <Link href={badlandsHref(quest)} onNavigate={follow}>
                {FIGHTS_COPY.choose} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </>
        )}
      </>
    );
  }
  if (fight !== undefined) {
    const { monster, hitPointsLeft } = fight;
    body = (
      <>
        {participating === true && (
          <Button
            className="fight-flee"
            disabled={busy}
            onClick={flee}
            variant="secondary"
          >
            {FIGHTS_COPY.flee}
          </Button>
        )}
        <p className="fight-line">{monster.line}</p>
        <meter
          aria-label={FIGHTS_COPY.meter(monster.name)}
          className="fight-meter"
          max={monster.hitPoints}
          min={0}
          value={hitPointsLeft}
        />
        <div className="fight-meta">
          <span>
            {FIGHTS_COPY.hitPointsLeft(hitPointsLeft, monster.hitPoints)}
          </span>
          <Attack power={monster.attack} />
        </div>
        {participating === true && <Stake atStake={atStake} />}
        {participating === false && (
          <p className="fight-stake">{FIGHTS_COPY.defeated(monster.name)}</p>
        )}
      </>
    );
  }
  const plain =
    fight === undefined && (onHome === true || introduction !== undefined);
  let headingClass = "fight-label";
  if (fight !== undefined) {
    headingClass = "fight-monster";
  } else if (plain) {
    headingClass = "sr-only";
  }
  let Heading: "h2" | "h3" = "h2";
  if (introduction === undefined && onHome === false) {
    Heading = "h3";
  }
  return (
    <section
      aria-labelledby={headingId}
      className="fight-card"
      data-plain={plain}
    >
      {fight !== undefined && <p className="fight-label">{label}</p>}
      <Heading
        className={headingClass}
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
      >
        {fight?.monster.name ?? label}
      </Heading>
      <NoticeSlot>
        {body}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <FormStatus>{status}</FormStatus>
        {fight === undefined && undoFight !== undefined && (
          <Button disabled={busy} onClick={undo} variant="quiet">
            {LISTS_COPY.undo}
          </Button>
        )}
      </NoticeSlot>
      <QuestFights fights={questFights} />
    </section>
  );
}

export { FightCard };
