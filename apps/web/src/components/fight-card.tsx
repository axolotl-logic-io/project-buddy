"use client";

import { Heart, LockKeyhole, Swords } from "lucide-react";
import Link from "next/link";
import { type JSX, useCallback, useId, useRef, useState } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type {
  FightId,
  FightInProgress,
  FightScope,
  QuestFight,
} from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { MONSTERS, type Monster } from "@/fights/monsters.ts";
import type { AtStake } from "@/health/health.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const NO_QUEST_FIGHTS: readonly QuestFight[] = [];

function Attack({ power }: { readonly power: number }): JSX.Element {
  return (
    <span className="fight-stat">
      <Swords aria-hidden="true" />
      {FIGHTS_COPY.attack(power)}
    </span>
  );
}

function RosterRow({
  monster,
  circle,
  busy,
  onChoose,
}: {
  readonly monster: Monster;
  readonly circle: number;
  readonly busy: boolean;
  readonly onChoose: (monster: Monster) => void;
}): JSX.Element {
  const locked = monster.circle > circle;
  const choose = useCallback(
    (): void => onChoose(monster),
    [monster, onChoose],
  );
  let choice = (
    <Button
      aria-label={FIGHTS_COPY.fightMonster(monster.name)}
      disabled={busy}
      onClick={choose}
      variant="secondary"
    >
      {FIGHTS_COPY.fight}
    </Button>
  );
  if (locked) {
    choice = (
      <span className="fight-stat">
        <LockKeyhole aria-hidden="true" />
        {FIGHTS_COPY.circle(monster.circle)}
      </span>
    );
  }
  return (
    <li className="fight-roster-row" data-locked={locked}>
      <div className="min-w-0">
        <h3 className="fight-monster">{monster.name}</h3>
        <p className="fight-line">{monster.line}</p>
        <div className="fight-stats">
          <Attack power={monster.attack} />
          <span className="fight-stat">
            <Heart aria-hidden="true" />
            {FIGHTS_COPY.hitPoints(monster.hitPoints)}
          </span>
        </div>
      </div>
      {choice}
    </li>
  );
}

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
  fight,
  circle,
  health,
  recurringTasks,
  atStake,
  quest,
  active = true,
  participating = true,
  questFights = NO_QUEST_FIGHTS,
}: {
  readonly fight: FightInProgress | undefined;
  readonly quest?: FightScope;
  readonly active?: boolean;
  readonly participating?: boolean;
  readonly questFights?: readonly QuestFight[];
  readonly circle: number;
  readonly health: number;
  readonly recurringTasks: number;
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [undoFight, setUndoFight] = useState<FightId>();
  const { start, busy, status, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  const canChoose = active === true && health > 0 && recurringTasks > 0;
  let label: string = FIGHTS_COPY.heading;
  let scope: string = FIGHTS_COPY.homeScope;
  let taskHint: string = FIGHTS_COPY.noTasks;
  if (quest !== undefined) {
    label = FIGHTS_COPY.questHeading;
    scope = FIGHTS_COPY.questScope;
    taskHint = FIGHTS_COPY.questNoTasks;
  }
  const focusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const choose = useCallback(
    (monster: Monster): void => {
      start(
        { kind: "start", monster: monster.id, quest },
        {
          keep: () => {
            setUndoFight(undefined);
            setOpen(false);
            focusHeading();
          },
        },
      );
    },
    [focusHeading, quest, start],
  );
  const flee = useCallback((): void => {
    if (fight === undefined) {
      return;
    }
    const { id, monster } = fight;
    focusHeading();
    start(
      { kind: "flee", fight: id, quest },
      {
        keep: () => setUndoFight(id),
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
        keep: () => setUndoFight(undefined),
        status: FIGHTS_COPY.fleeUndone,
      },
    );
  }, [focusHeading, quest, start, undoFight]);
  const closeFocus = useCallback(
    (event: Event): void => {
      if (fight !== undefined) {
        event.preventDefault();
        focusHeading();
      }
    },
    [fight, focusHeading],
  );

  let body = (
    <>
      {canChoose === true && (
        <p className="fight-empty">
          {FIGHTS_COPY.scopePreview(scope, recurringTasks)}
        </p>
      )}
      {recurringTasks === 0 && <p className="fight-empty">{taskHint}</p>}
      {active === false && (
        <p className="fight-empty">{FIGHTS_COPY.inactive}</p>
      )}
      {health === 0 && <p className="fight-empty">{FIGHTS_COPY.noHealth}</p>}
      {canChoose === true && (
        <FormDialog
          closeLabel={FIGHTS_COPY.close}
          onCloseAutoFocus={closeFocus}
          onOpenChange={setOpen}
          open={open}
          portalContainer={portal ?? undefined}
          title={FIGHTS_COPY.choose}
          trigger={
            <Button className="self-start" variant="secondary">
              {FIGHTS_COPY.choose}
            </Button>
          }
        >
          <div className="fight-roster">
            <p className="fight-scope">
              {FIGHTS_COPY.scope(scope, recurringTasks)}
            </p>
            {problem !== undefined && <Alert>{problem}</Alert>}
            <ul>
              {MONSTERS.map((monster) => (
                <RosterRow
                  busy={busy}
                  circle={circle}
                  key={monster.id}
                  monster={monster}
                  onChoose={choose}
                />
              ))}
            </ul>
          </div>
        </FormDialog>
      )}
    </>
  );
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
  let headingClass = "fight-label";
  if (fight !== undefined) {
    headingClass = "fight-monster";
  }
  let Heading: "h2" | "h3" = "h2";
  let portalRef: typeof setPortal | undefined;
  if (quest !== undefined) {
    Heading = "h3";
    portalRef = setPortal;
  }
  return (
    <section aria-labelledby={headingId} className="fight-card" ref={portalRef}>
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
        {open === false && problem !== undefined && <Alert>{problem}</Alert>}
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
