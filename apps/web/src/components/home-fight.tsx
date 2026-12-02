"use client";

import { Heart, LockKeyhole, Swords } from "lucide-react";
import { type JSX, useCallback, useId, useRef, useState } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { FightId, HomeFight } from "@/fights/home-fight.ts";
import { changeHomeFightAction } from "@/fights/home-fight-actions.ts";
import { MONSTERS, type Monster } from "@/fights/monsters.ts";
import type { AtStake } from "@/health/health.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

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

function FightCard({
  fight,
  circle,
  health,
  recurringTasks,
  atStake,
}: {
  readonly fight: HomeFight | undefined;
  readonly circle: number;
  readonly health: number;
  readonly recurringTasks: number;
  readonly atStake: readonly AtStake[];
}): JSX.Element {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [undoFight, setUndoFight] = useState<FightId>();
  const { start, busy, status, problem } = useQuestAction(
    changeHomeFightAction,
    FIGHTS_COPY.unavailable,
  );
  const canChoose = health > 0 && recurringTasks > 0;
  const focusHeading = useCallback((): void => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const choose = useCallback(
    (monster: Monster): void => {
      start(
        { kind: "start", monster: monster.id },
        {
          keep: () => {
            setUndoFight(undefined);
            setOpen(false);
            focusHeading();
          },
        },
      );
    },
    [focusHeading, start],
  );
  const flee = useCallback((): void => {
    if (fight === undefined) {
      return;
    }
    const { id, monster } = fight;
    focusHeading();
    start(
      { kind: "flee", fight: id },
      {
        keep: () => setUndoFight(id),
        status: FIGHTS_COPY.fled(monster.name),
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
        keep: () => setUndoFight(undefined),
        status: FIGHTS_COPY.fleeUndone,
      },
    );
  }, [focusHeading, start, undoFight]);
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
          {FIGHTS_COPY.scopePreview(recurringTasks)}
        </p>
      )}
      {recurringTasks === 0 && (
        <p className="fight-empty">{FIGHTS_COPY.noTasks}</p>
      )}
      {health === 0 && <p className="fight-empty">{FIGHTS_COPY.noHealth}</p>}
      {canChoose === true && (
        <FormDialog
          closeLabel={FIGHTS_COPY.close}
          onCloseAutoFocus={closeFocus}
          onOpenChange={setOpen}
          open={open}
          title={FIGHTS_COPY.choose}
          trigger={
            <Button className="self-start" variant="secondary">
              {FIGHTS_COPY.choose}
            </Button>
          }
        >
          <div className="fight-roster">
            <p className="fight-scope">{FIGHTS_COPY.scope(recurringTasks)}</p>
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
        <Button
          className="fight-flee"
          disabled={busy}
          onClick={flee}
          variant="secondary"
        >
          {FIGHTS_COPY.flee}
        </Button>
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
        <Stake atStake={atStake} />
      </>
    );
  }
  let headingClass = "fight-label";
  if (fight !== undefined) {
    headingClass = "fight-monster";
  }
  return (
    <section aria-labelledby={headingId} className="fight-card">
      {fight !== undefined && (
        <p className="fight-label">{FIGHTS_COPY.heading}</p>
      )}
      <h2
        className={headingClass}
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
      >
        {fight?.monster.name ?? FIGHTS_COPY.heading}
      </h2>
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
    </section>
  );
}

export { FightCard };
