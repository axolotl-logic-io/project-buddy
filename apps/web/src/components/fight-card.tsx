"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { type JSX, use, useCallback, useId, useRef, useState } from "react";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import { Attack, MonsterArt } from "@/components/monster-details.tsx";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { FightId } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { badlandsHref, type FightView } from "@/fights/fight-view.ts";
import type { AtStake } from "@/health/health.ts";
import type { QuestId } from "@/ids.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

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

function FightCard({
  view: { fight, expired, taskCount, atStake, reasons },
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
  let label: string = FIGHTS_COPY.heading;
  const fightQuest = fight?.quest;
  if (
    fightQuest !== undefined ||
    (fight === undefined && quest !== undefined)
  ) {
    label = FIGHTS_COPY.questHeading;
  } else if (fight === undefined && expired !== undefined) {
    label = FIGHTS_COPY.resultHeading;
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
        status: FIGHTS_COPY.fled(monster.name),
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
    expired === undefined &&
    status === undefined &&
    problem === undefined
  ) {
    return null;
  }
  let body: JSX.Element | undefined;
  if (onHome === false && fight === undefined) {
    body = (
      <>
        {reasons.length > 0 && (
          <p className="fight-empty">
            {FIGHTS_COPY.emptyQuestFight} {reasons.join(" ")}
          </p>
        )}
        {reasons.length === 0 && (
          <>
            <p className="fight-empty">{FIGHTS_COPY.scopePreview(taskCount)}</p>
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
    const { monster, participating } = fight;
    body = (
      <>
        {fightQuest !== undefined && (
          <p className="fight-fighters">
            {FIGHTS_COPY.fighters(fight.fighters)}
          </p>
        )}
        {participating === true && <Stake atStake={atStake} />}
        {!participating && fight.defeated && (
          <p className="fight-empty">{FIGHTS_COPY.defeated(monster.name)}</p>
        )}
        {!participating &&
          reasons.map((reason) => (
            <p className="fight-empty" key={reason}>
              {reason}
            </p>
          ))}
      </>
    );
  }
  const plain = fight === undefined && onHome === true;
  let headingClass = "fight-label";
  if (fight !== undefined) {
    headingClass = "fight-monster";
  } else if (plain) {
    headingClass = "sr-only";
  }
  let Heading: "h2" | "h3" = "h2";
  if (onHome === false) {
    Heading = "h3";
  }
  return (
    <section
      aria-labelledby={headingId}
      className="fight-card"
      data-plain={plain}
    >
      <NoticeSlot>
        <div className="fight-summary" data-active={fight !== undefined}>
          {fight !== undefined && (
            <div className="fight-portrait">
              <MonsterArt monster={fight.monster} />
            </div>
          )}
          <div className="fight-identity">
            {fight !== undefined && (
              <p className="fight-label">
                {label}
                {fightQuest !== undefined && quest !== fightQuest.id && (
                  <>
                    {FIGHTS_COPY.questLabelSeparator}
                    <Link
                      className="text-link"
                      href={`/quests/${fightQuest.id}`}
                    >
                      {fightQuest.name}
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
              {fight?.monster.name ?? label}
            </Heading>
          </div>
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
                  disabled={busy || reasons.length > 0}
                  onClick={join}
                  variant="secondary"
                >
                  {FIGHTS_COPY.join}
                </Button>
              )}
              <p className="fight-line">{fight.monster.line}</p>
              <div className="fight-progress">
                <meter
                  aria-label={FIGHTS_COPY.meter(fight.monster.name)}
                  className="fight-meter"
                  max={fight.monster.hitPoints}
                  min={0}
                  value={fight.hitPointsLeft}
                />
                <div className="fight-meta">
                  <span className="text-damage">
                    {FIGHTS_COPY.hitPointsLeft(
                      fight.hitPointsLeft,
                      fight.monster.hitPoints,
                    )}
                  </span>
                  <Attack power={fight.monster.attack} />
                  {fight.deadline !== undefined && (
                    <FightTimeLeft key={fight.id} {...fight.deadline} />
                  )}
                </div>
              </div>
            </>
          )}
        </div>
        {fight === undefined && expired !== undefined && (
          <Notice>{FIGHTS_COPY.expired(expired.name)}</Notice>
        )}
        {body}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <FormStatus>{status}</FormStatus>
        {fight?.participating !== true && undoFight !== undefined && (
          <Button disabled={busy} onClick={undo} variant="quiet">
            {LISTS_COPY.undo}
          </Button>
        )}
      </NoticeSlot>
    </section>
  );
}

export { FightCard };
