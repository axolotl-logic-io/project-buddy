"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useCallback, useId, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import {
  MonsterArt,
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
import { canHit, type Monster, type MonsterId } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

function FightTile({
  monster,
  action,
  detail,
  children,
}: {
  readonly monster: Monster;
  readonly action: ReactNode;
  readonly detail: ReactNode;
  readonly children?: ReactNode;
}): JSX.Element {
  return (
    <li className="badlands-tile grid min-w-0 items-start gap-3 rounded-box border border-line bg-surface p-3">
      <MonsterMedallion monster={monster} />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h3 className="fight-monster min-w-0 self-center">{monster.name}</h3>
          {action}
        </div>
        {detail}
        <MonsterStats monster={monster} />
        {children}
      </div>
    </li>
  );
}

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
    <li className="badlands-monster-card">
      <div className="badlands-monster-drawing">
        <MonsterArt monster={monster} />
      </div>
      <h3 className="badlands-monster-name">{monster.name}</h3>
      <dl className="badlands-monster-stats">
        <div>
          <dt>{FIGHTS_COPY.weakAgainstLabel}</dt>
          <dd>{FIGHTS_COPY.weakness(monster)}</dd>
        </div>
        <div>
          <dt>{FIGHTS_COPY.attacksWithLabel}</dt>
          <dd>{FIGHTS_COPY.tradingCardAttack(monster)}</dd>
        </div>
        <div>
          <dt>{FIGHTS_COPY.damageLabel}</dt>
          <dd>{FIGHTS_COPY.tradingCardDamage(monster)}</dd>
        </div>
      </dl>
      <div className="badlands-monster-footer">
        <span>{FIGHTS_COPY.hitPoints(monster.hitPoints)}</span>
        {slayings !== undefined && (
          <strong>{FIGHTS_COPY.slain(slayings.count)}</strong>
        )}
        {choose !== undefined && (
          <Button
            aria-describedby={description}
            aria-label={FIGHTS_COPY.fightMonster(monster.name)}
            className="ms-auto"
            disabled={busy || reason !== undefined}
            onClick={fight}
            variant="secondary"
          >
            {FIGHTS_COPY.fight}
          </Button>
        )}
      </div>
      {reason !== undefined && (
        <p className="badlands-monster-reason" id={reasonId}>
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
    <FightTile
      monster={monster}
      action={
        blockers.length === 0 && (
          <Button
            aria-label={FIGHTS_COPY.joinMonster(monster.name)}
            className="shrink-0 whitespace-nowrap bg-transparent text-primary text-sm"
            disabled={busy}
            onClick={choose}
            variant="secondary"
          >
            {FIGHTS_COPY.join}
          </Button>
        )
      }
      detail={
        <p className="wrap-anywhere text-muted text-sm">
          <Link
            className="inline-flex min-h-(--target-size) min-w-(--target-size) items-center text-link"
            href={`/quests/${quest.id}`}
          >
            {quest.name}
          </Link>
          {FIGHTS_COPY.questLabelSeparator}
          <span className="text-health">
            {FIGHTS_COPY.remaining(monster, hitPointsLeft)}
          </span>
          {FIGHTS_COPY.questLabelSeparator}
          {FIGHTS_COPY.fighterNames(fighters)}
        </p>
      }
    >
      {fight.deadline !== undefined && <FightTimeLeft {...fight.deadline} />}
      {blockers.length > 0 && (
        <FightBlockers blockers={blockers} className="mt-2 mb-0" />
      )}
    </FightTile>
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
    lockedCircles,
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
    <div className="workspace-content @container">
      {(fight !== undefined ||
        blockers.length > 0 ||
        introduction !== undefined) && (
        <div className="text-muted text-sm">
          {fight !== undefined && (
            <p>
              {FIGHTS_COPY.finishFight(fight.monster.name)}{" "}
              <Link
                className="wrap-anywhere inline-flex min-h-(--target-size) min-w-(--target-size) items-center self-start text-link"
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
            <FightBlockers blockers={blockers} className="mb-0" />
          )}
        </div>
      )}
      {fight === undefined && result?.outcome === "expired" && (
        <Notice>{FIGHTS_COPY.expired(result.monster.name)}</Notice>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
      {hasQuestFights && (
        <section aria-label={FIGHTS_COPY.questFights}>
          <h2 className="mb-1.5 font-heading font-semibold text-lg text-primary">
            {FIGHTS_COPY.questFights}
          </h2>
          <ul
            aria-label={FIGHTS_COPY.questFights}
            className="grid @2xl:grid-cols-3 @xl:grid-cols-2 gap-2"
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
      <section aria-label={FIGHTS_COPY.monstersHeading}>
        <h2 className="mb-1.5 font-heading font-semibold text-lg text-primary">
          {FIGHTS_COPY.monstersHeading}
        </h2>
        <ul className="badlands-monster-grid">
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
          {lockedCircles.map((circle) => (
            <li className="badlands-locked-card" key={circle}>
              <h3 className="font-heading font-semibold">
                {FIGHTS_COPY.locked}
              </h3>
              <UnlockCircle circle={circle} />
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-2 border-line/45 border-t pt-2 text-muted text-xs">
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
