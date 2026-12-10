"use client";

import Link from "next/link";
import { type JSX, useCallback, useId, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import {
  MonsterMedallion,
  MonsterStats,
  UnlockCircle,
} from "@/components/monster-details.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, Notice } from "@/components/ui/form-message.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { BadlandsView, JoinableFight } from "@/fights/badlands.ts";
import type { BestiaryRow } from "@/fights/bestiary.ts";
import type { QuestFight } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { fightHref, fightPlace } from "@/fights/fight-view.ts";
import { canHit, type MonsterId } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

// A monster the user can choose, with its briefing for the fight they
// would start.
function MonsterTile({
  row: { monster, slayings },
  reason,
  choose,
  busy,
}: {
  readonly row: BestiaryRow;
  readonly reason: string | undefined;
  readonly choose: ((monster: MonsterId) => void) | undefined;
  readonly busy: boolean;
}): JSX.Element {
  const reasonId = useId();
  let description: string | undefined;
  if (reason !== undefined) {
    description = reasonId;
  }
  const fight = useCallback((): void => {
    choose?.(monster.id);
  }, [choose, monster.id]);
  return (
    <li className="badlands-tile badlands-monster">
      <MonsterMedallion monster={monster} />
      <div className="min-w-0">
        <div className="fight-monster-heading">
          <h3 className="fight-monster">{monster.name}</h3>
          {choose !== undefined && (
            <Button
              aria-describedby={description}
              aria-label={FIGHTS_COPY.fightMonster(monster.name)}
              disabled={busy || reason !== undefined}
              onClick={fight}
              variant="secondary"
            >
              {FIGHTS_COPY.fight}
            </Button>
          )}
        </div>
        <p className="fight-line">{monster.line}</p>
        <MonsterStats monster={monster}>
          {slayings !== undefined && (
            <strong className="badlands-slain">
              {FIGHTS_COPY.slain(slayings.count)}
            </strong>
          )}
        </MonsterStats>
      </div>
      {reason !== undefined && (
        <p className="badlands-disabled-reason" id={reasonId}>
          {reason}
        </p>
      )}
    </li>
  );
}

// A quest fight the user can join, with its briefing and the time it has
// left, or what stops them joining.
function JoinRow({
  joinable: { fight, blockers },
  busy,
  join,
}: {
  readonly joinable: JoinableFight;
  readonly busy: boolean;
  readonly join: (fight: QuestFight) => void;
}): JSX.Element {
  const { quest, monster, hitPointsLeft, fighters } = fight;
  const choose = useCallback((): void => {
    join(fight);
  }, [join, fight]);
  return (
    <li className="badlands-tile badlands-monster">
      <MonsterMedallion monster={monster} />
      <div className="min-w-0">
        <div className="fight-monster-heading">
          <h3 className="fight-monster">{monster.name}</h3>
          {blockers.length === 0 && (
            <Button
              aria-label={FIGHTS_COPY.joinMonster(monster.name)}
              disabled={busy}
              onClick={choose}
              variant="secondary"
            >
              {FIGHTS_COPY.join}
            </Button>
          )}
        </div>
        <p className="badlands-join-detail">
          <Link className="text-link" href={`/quests/${quest.id}`}>
            {quest.name}
          </Link>
          {FIGHTS_COPY.questLabelSeparator}
          <span className="text-health">
            {FIGHTS_COPY.remaining(monster, hitPointsLeft)}
          </span>
          {FIGHTS_COPY.questLabelSeparator}
          {FIGHTS_COPY.fighterNames(fighters)}
        </p>
        <MonsterStats monster={monster} />
        {fight.deadline !== undefined && <FightTimeLeft {...fight.deadline} />}
        {blockers.length > 0 && <FightBlockers blockers={blockers} />}
      </div>
    </li>
  );
}

function Badlands({ view }: { readonly view: BadlandsView }): JSX.Element {
  const {
    quest,
    fight,
    result,
    blockers,
    work,
    withinReach,
    fartherOut,
    questFights,
  } = view;
  const { start, busy, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  const [startedFight, setStartedFight] = useState(false);
  const focusFightLink = useCallback(
    (link: HTMLAnchorElement | null): void => {
      if (startedFight === true) {
        link?.focus();
      }
    },
    [startedFight],
  );
  const showFight = useCallback((): void => {
    setStartedFight(true);
  }, []);
  const choose = useCallback(
    (monster: MonsterId): void => {
      start({ kind: "start", monster, quest: quest?.id }, { keep: showFight });
    },
    [quest?.id, showFight, start],
  );
  const join = useCallback(
    ({ id, quest: destination }: QuestFight): void => {
      start(
        { kind: "join", fight: id, quest: destination.id },
        { keep: showFight },
      );
    },
    [showFight, start],
  );
  let fightChoice: typeof choose | undefined;
  if (fight === undefined && blockers.length === 0) {
    fightChoice = choose;
  }
  const hasQuestFights = questFights.length > 0;
  let introduction: string | undefined;
  if (
    fightChoice !== undefined &&
    (quest !== undefined ||
      hasQuestFights ||
      work.recurring + work.oneOff + work.words > 0)
  ) {
    let scope: string = FIGHTS_COPY.badlandsScope;
    if (quest !== undefined) {
      scope = FIGHTS_COPY.questScope;
    }
    introduction = FIGHTS_COPY.introduction(scope, work, hasQuestFights);
  }
  return (
    <div className="workspace-content badlands">
      {(fight !== undefined ||
        blockers.length > 0 ||
        introduction !== undefined) && (
        <div className="badlands-intro">
          {fight !== undefined && (
            <p>
              {FIGHTS_COPY.finishFight(fight.monster.name)}{" "}
              <Link
                className="badlands-fight-link text-link"
                href={fightHref(fight)}
                ref={focusFightLink}
              >
                {fightPlace(fight)}
              </Link>
              {fight.deadline !== undefined && (
                <>
                  {FIGHTS_COPY.questLabelSeparator}
                  <FightTimeLeft key={fight.id} {...fight.deadline} />
                </>
              )}
            </p>
          )}
          {introduction !== undefined && <p>{introduction}</p>}
          {fight === undefined && blockers.length > 0 && (
            <FightBlockers blockers={blockers} />
          )}
        </div>
      )}
      {fight === undefined && result?.outcome === "expired" && (
        <Notice>{FIGHTS_COPY.expired(result.monster.name)}</Notice>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
      {hasQuestFights && (
        <section aria-label={FIGHTS_COPY.questFights}>
          <h2 className="badlands-heading">{FIGHTS_COPY.questFights}</h2>
          <ul
            aria-label={FIGHTS_COPY.questFights}
            className="badlands-within badlands-quest-fights"
          >
            {questFights.map((each) => (
              <JoinRow
                busy={busy}
                join={join}
                joinable={each}
                key={each.fight.id}
              />
            ))}
          </ul>
        </section>
      )}
      <section aria-label={FIGHTS_COPY.withinReach}>
        <h2 className="badlands-heading">{FIGHTS_COPY.withinReach}</h2>
        <ul className="badlands-within">
          {withinReach.map((row) => {
            let reason: string | undefined;
            if (fightChoice !== undefined && !canHit(row.monster, work)) {
              reason = FIGHTS_COPY.requiredWork(
                row.monster,
                quest !== undefined,
              );
            }
            return (
              <MonsterTile
                busy={busy}
                choose={fightChoice}
                key={row.monster.id}
                reason={reason}
                row={row}
              />
            );
          })}
        </ul>
      </section>
      {fartherOut.length > 0 && (
        <section aria-label={FIGHTS_COPY.fartherOut}>
          <h2 className="badlands-heading">{FIGHTS_COPY.fartherOut}</h2>
          <p className="badlands-hint">{FIGHTS_COPY.higherCircle}</p>
          <ul className="badlands-farther">
            {fartherOut.map(({ row: { monster }, experienceToGo }) => (
              <li key={monster.id}>
                <MonsterMedallion monster={monster} small={true} />
                <b>{monster.name}</b>
                <UnlockCircle circle={monster.circle} />
                <span>{FIGHTS_COPY.experienceToUnlock(experienceToGo)}</span>
                {monster.fightDays !== undefined && (
                  <span>{FIGHTS_COPY.timeLimit(monster.fightDays)}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="badlands-credit">
        {FIGHTS_COPY.artCredit(
          <a className="text-link" href={FIGHTS_COPY.artSource} key="source">
            {FIGHTS_COPY.artSourceName}
          </a>,
          <Link
            className="text-link"
            href="/licenses/monster-art.txt"
            key="license"
            prefetch={false}
            rel="license"
          >
            {FIGHTS_COPY.artLicense}
          </Link>,
        )}
      </p>
    </div>
  );
}

export { Badlands };
