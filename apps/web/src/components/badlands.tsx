"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { type JSX, useCallback, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightBriefing } from "@/components/fight-briefing.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import {
  MonsterMedallion,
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
import type { MonsterId } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

// A monster the user can choose, with its briefing for the fight they
// would start.
function MonsterTile({
  row: { monster, slayings },
  tasks,
  choose,
  busy,
}: {
  readonly row: BestiaryRow;
  readonly tasks: string;
  readonly choose: ((monster: MonsterId) => void) | undefined;
  readonly busy: boolean;
}): JSX.Element {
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
              aria-label={FIGHTS_COPY.fightMonster(monster.name)}
              disabled={busy}
              onClick={fight}
              variant="secondary"
            >
              {FIGHTS_COPY.fight}
            </Button>
          )}
        </div>
        <p className="fight-line">{monster.line}</p>
        <div className="fight-stats">
          <span className="fight-stat text-health">
            <Heart aria-hidden="true" />
            {FIGHTS_COPY.hitPoints(monster.hitPoints)}
          </span>
          {slayings !== undefined && (
            <strong className="badlands-slain">
              {FIGHTS_COPY.slain(slayings.count)}
            </strong>
          )}
        </div>
        <FightBriefing monster={monster} tasks={tasks} />
      </div>
    </li>
  );
}

// A quest fight the user can join, with its briefing and the time it has
// left, or what stops them joining.
function JoinRow({
  joinable: { fight, taskCount, blockers },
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
            {FIGHTS_COPY.hitPointsLeft(hitPointsLeft, monster.hitPoints)}
          </span>
          {FIGHTS_COPY.questLabelSeparator}
          {FIGHTS_COPY.fighterNames(fighters)}
        </p>
        <FightBriefing
          deadline={fight.deadline}
          monster={monster}
          tasks={FIGHTS_COPY.questTasks(taskCount, quest.name)}
        />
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
    taskCount,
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
  let backHref: "/" | `/quests/${string}` = "/";
  let backName: string = HOME_COPY.heading;
  let scope: string = FIGHTS_COPY.homeScope;
  let tasks = FIGHTS_COPY.homeTasks(taskCount);
  if (quest !== undefined) {
    backHref = `/quests/${quest.id}`;
    backName = quest.name;
    scope = FIGHTS_COPY.questScope;
    tasks = FIGHTS_COPY.questTasks(taskCount, quest.name);
  }
  return (
    <div className="workspace-content badlands">
      <Link className="badlands-back text-link" href={backHref}>
        {FIGHTS_COPY.back(backName)}
      </Link>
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
        {fight === undefined && blockers.length === 0 && (
          <p>
            {FIGHTS_COPY.introduction(scope, taskCount, questFights.length > 0)}
          </p>
        )}
        {fight === undefined && blockers.length > 0 && (
          <FightBlockers blockers={blockers} />
        )}
      </div>
      {fight === undefined && result?.outcome === "expired" && (
        <Notice>{FIGHTS_COPY.expired(result.monster.name)}</Notice>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
      {questFights.length > 0 && (
        <section aria-label={FIGHTS_COPY.questFights}>
          <h2 className="badlands-heading">{FIGHTS_COPY.questFights}</h2>
          <ul aria-label={FIGHTS_COPY.questFights} className="badlands-within">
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
          {withinReach.map((row) => (
            <MonsterTile
              busy={busy}
              choose={fightChoice}
              key={row.monster.id}
              row={row}
              tasks={tasks}
            />
          ))}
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
