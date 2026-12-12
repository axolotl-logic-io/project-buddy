"use client";

import { type JSX, useCallback, useId, useState } from "react";
import { FightBlockers } from "@/components/fight-blockers.tsx";
import { FightTimeLeft } from "@/components/fight-time-left.tsx";
import { MonsterArt } from "@/components/monster-art.tsx";
import { MONSTER_INK } from "@/components/monster-art-classes.ts";
import {
  MonsterAttackStat,
  MonsterMedallion,
  UnlockCircle,
} from "@/components/monster-details.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, Notice } from "@/components/ui/form-message.tsx";
import { WorkspaceContent } from "@/components/ui/page-workspace.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { BadlandsView } from "@/fights/badlands.ts";
import type { BestiaryRow } from "@/fights/bestiary.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import { fightPlace } from "@/fights/fight-view.ts";
import { canHit, type MonsterId } from "@/fights/monsters.ts";
import { formatCount } from "@/ui/copy/count.ts";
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

function Badlands({ view }: { readonly view: BadlandsView }): JSX.Element {
  const { quest, fight, result, blockers, work, withinReach, lockedCircles } =
    view;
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
      start({ kind: "start", monster }, { keep: showFight });
    },
    [showFight, start],
  );
  let fightChoice: typeof choose | undefined;
  if (fight === undefined && blockers.length === 0) {
    fightChoice = choose;
  }
  return (
    <WorkspaceContent className="@container">
      {fight !== undefined && (
        <Notice
          leading={
            <MonsterMedallion monster={fight.monster} showBadge={false} />
          }
        >
          {FIGHTS_COPY.finishFight(fight.monster.name)}{" "}
          {fight.quest === undefined && (
            <>
              <TextLink
                className="wrap-anywhere min-w-(--target-size) font-semibold"
                href="/"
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
            </>
          )}
          {fight.quest !== undefined && <strong>{fightPlace(fight)}</strong>}
        </Notice>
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
