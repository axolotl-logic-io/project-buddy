"use client";

import { type JSX, type ReactNode, useCallback, useId, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { MONSTER_NAME_CLASSES } from "@/components/fight-classes.ts";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import { MonsterArt } from "@/components/monster-art.tsx";
import { MONSTER_INK } from "@/components/monster-art-classes.ts";
import {
  MonsterAttackStat,
  MonsterMedallion,
  MonsterStats,
  UnlockCircle,
} from "@/components/monster-details.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, Notice } from "@/components/ui/form-message.tsx";
import { WorkspaceContent } from "@/components/ui/page-workspace.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { BadlandsView, JoinableFight } from "@/fights/badlands.ts";
import type { BestiaryRow } from "@/fights/bestiary.ts";
import type { QuestFight } from "@/fights/fight.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { fightHref, fightPlace } from "@/fights/fight-view.ts";
import { canHit, type Monster, type MonsterId } from "@/fights/monsters.ts";
import { formatCount } from "@/ui/copy/count.ts";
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
    <li className="bg-(color:--content-surface) grid min-w-0 grid-cols-fight-tile items-start gap-3 rounded-box border border-line p-3">
      <MonsterMedallion monster={monster} />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`min-w-0 self-center ${MONSTER_NAME_CLASSES}`}>
            {monster.name}
          </h3>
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
    <li className="bg-(color:--content-surface) flex w-full min-w-0 max-w-60 flex-col overflow-hidden rounded-control border-2 border-line">
      <div className={`relative aspect-monster ${MONSTER_INK}`}>
        <MonsterArt layout="tile" monster={monster} />
      </div>
      <div className="flex items-center justify-between gap-2 border-line border-y-2 bg-monster-heading px-3 py-1.5 text-monster-ink">
        <h2 className="wrap-anywhere min-h-(--target-size) min-w-0 content-center font-heading font-semibold text-xl leading-monster-name">
          {monster.name}
        </h2>
        {choose !== undefined && (
          <Button
            aria-describedby={description}
            aria-label={FIGHTS_COPY.fightMonster(monster.name)}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-0 text-sm"
            disabled={busy || reason !== undefined}
            onClick={fight}
            variant="primary"
          >
            {FIGHTS_COPY.fight}
          </Button>
        )}
      </div>
      <dl className="bg-(color:--card-paper) [&_dd]:wrap-anywhere grid flex-1 content-start gap-2 p-2.5 text-sm [&_dd]:font-semibold [&_dt]:text-muted [&_dt]:text-xs">
        <div>
          <dt>{FIGHTS_COPY.hitPointsLabel}</dt>
          <dd>{formatCount(monster.hitPoints)}</dd>
        </div>
        <div>
          <dt>{FIGHTS_COPY.weakAgainstLabel}</dt>
          <dd>{FIGHTS_COPY.weakness(monster)}</dd>
        </div>
        <MonsterAttackStat monster={monster} />
      </dl>
      {slayings !== undefined && (
        <strong className="mt-auto px-2 pb-2 text-muted text-xs">
          {FIGHTS_COPY.slain(slayings.count)}
        </strong>
      )}
      {reason !== undefined && (
        <p className="px-2 pb-2 text-muted text-sm" id={reasonId}>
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
            className="shrink-0 whitespace-nowrap text-sm"
            disabled={busy}
            onClick={choose}
            variant="outline"
          >
            {FIGHTS_COPY.join}
          </Button>
        )
      }
      detail={
        <p className="wrap-anywhere text-muted text-sm">
          <TextLink
            className="inline-flex min-h-(--target-size) min-w-(--target-size) items-center"
            href={`/quests/${quest.id}`}
          >
            {quest.name}
          </TextLink>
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
  return (
    <WorkspaceContent className="@container">
      {fight !== undefined && (
        <Notice
          leading={
            <MonsterMedallion monster={fight.monster} showBadge={false} />
          }
        >
          {FIGHTS_COPY.finishFight(fight.monster.name)}{" "}
          <TextLink
            className="wrap-anywhere min-w-(--target-size) font-semibold"
            href={fightHref(fight)}
            ref={focusFightLink}
          >
            {fightPlace(fight)}
          </TextLink>
          {fight.deadline !== undefined && (
            <>
              {FIGHTS_COPY.questLabelSeparator}
              <FightTimeLeft key={fight.id} {...fight.deadline} />
            </>
          )}
        </Notice>
      )}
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
      <ul
        aria-label={FIGHTS_COPY.monstersLabel}
        className="grid grid-cols-badlands-monsters gap-3"
      >
        {withinReach.map((row) => {
          let reason: string | undefined;
          if (fightChoice !== undefined && !canHit(row.monster, work)) {
            reason = FIGHTS_COPY.requiredWork(row.monster, quest !== undefined);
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
          <li
            className="bg-(color:--content-surface) flex min-h-28 w-full min-w-0 max-w-60 flex-col items-center justify-center gap-1 rounded-control border-2 border-line border-dashed p-3 text-muted"
            key={circle}
          >
            <h2 className="font-heading font-semibold">{FIGHTS_COPY.locked}</h2>
            <UnlockCircle circle={circle} />
          </li>
        ))}
      </ul>
      {fight === undefined && blockers.length > 0 && (
        <FightBlockers blockers={blockers} className="mb-0 text-muted" />
      )}
      {fight === undefined && result?.outcome === "expired" && (
        <Notice>{FIGHTS_COPY.expired(result.monster.name)}</Notice>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
      <p className="mt-2 border-line/45 border-t pt-2 text-muted text-xs">
        {FIGHTS_COPY.artCredit(
          <TextLink as="a" href={FIGHTS_COPY.artSource} key="source">
            {FIGHTS_COPY.artSourceName}
          </TextLink>,
          <TextLink
            href="/licenses/monster-art.txt"
            key="license"
            prefetch={false}
            rel="license"
          >
            {FIGHTS_COPY.artLicense}
          </TextLink>,
        )}
      </p>
    </WorkspaceContent>
  );
}

export { Badlands };
