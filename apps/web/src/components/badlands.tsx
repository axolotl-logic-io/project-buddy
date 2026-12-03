"use client";

import Link from "next/link";
import { type JSX, useCallback, useState } from "react";
import { FightCard } from "@/components/fight-card.tsx";
import { MonsterDetails, UnlockCircle } from "@/components/monster-details.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { BadlandsView } from "@/fights/badlands.ts";
import type { BestiaryRow } from "@/fights/bestiary.ts";
import { changeFightAction } from "@/fights/fight-actions.ts";
import type { MonsterId } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

function MonsterTile({
  row: { monster, slayings },
  choose,
  busy,
}: {
  readonly row: BestiaryRow;
  readonly choose: ((monster: MonsterId) => void) | undefined;
  readonly busy: boolean;
}): JSX.Element {
  const fight = useCallback((): void => {
    choose?.(monster.id);
  }, [choose, monster.id]);
  return (
    <li className="badlands-tile">
      <MonsterDetails
        action={
          choose !== undefined && (
            <Button
              aria-label={FIGHTS_COPY.fightMonster(monster.name)}
              disabled={busy}
              onClick={fight}
              variant="secondary"
            >
              {FIGHTS_COPY.fight}
            </Button>
          )
        }
        monster={monster}
        slain={slayings?.count}
      />
    </li>
  );
}

function Badlands({ view }: { readonly view: BadlandsView }): JSX.Element {
  const { quest, fight, reasons, withinReach, fartherOut, questFights } = view;
  const { start, busy, problem } = useQuestAction(
    changeFightAction,
    FIGHTS_COPY.unavailable,
  );
  const [starts, setStarts] = useState(0);
  const choose = useCallback(
    (monster: MonsterId): void => {
      start(
        { kind: "start", monster, quest: quest?.id },
        {
          keep: () => {
            setStarts((count) => count + 1);
          },
        },
      );
    },
    [quest?.id, start],
  );
  let fightChoice: typeof choose | undefined;
  if (fight === undefined && reasons.length === 0) {
    fightChoice = choose;
  }
  let backHref: "/" | `/quests/${string}` = "/";
  let backName: string = HOME_COPY.heading;
  let scope: string = FIGHTS_COPY.homeScope;
  if (quest !== undefined) {
    backHref = `/quests/${quest.id}`;
    backName = quest.name;
    scope = FIGHTS_COPY.questScope;
  }
  return (
    <div className="workspace-content badlands">
      <Link className="badlands-back text-link" href={backHref}>
        {FIGHTS_COPY.back(backName)}
      </Link>
      <FightCard
        focusFight={starts > 0}
        key={starts}
        introduction={
          <div className="badlands-intro">
            {reasons.length === 0 && (
              <p>{FIGHTS_COPY.introduction(scope, view.recurringTasks)}</p>
            )}
            {reasons.map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
          </div>
        }
        quest={quest?.id}
        questFights={questFights}
        view={view}
      />
      <section aria-label={FIGHTS_COPY.withinReach}>
        <h2 className="badlands-heading">{FIGHTS_COPY.withinReach}</h2>
        {fight !== undefined && (
          <p className="badlands-hint">
            {FIGHTS_COPY.finishFight(fight.monster.name)}
          </p>
        )}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <ul className="badlands-within">
          {withinReach.map((row) => (
            <MonsterTile
              busy={busy}
              choose={fightChoice}
              key={row.monster.id}
              row={row}
            />
          ))}
        </ul>
      </section>
      {fartherOut.length > 0 && (
        <section aria-label={FIGHTS_COPY.fartherOut}>
          <h2 className="badlands-heading">{FIGHTS_COPY.fartherOut}</h2>
          <p className="badlands-hint">{FIGHTS_COPY.higherCircle}</p>
          <ul className="badlands-farther">
            {fartherOut.map(({ monster }) => (
              <li key={monster.id}>
                <b>{monster.name}</b>
                <UnlockCircle circle={monster.circle} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export { Badlands };
