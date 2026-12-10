import {
  Clock,
  Crosshair,
  Feather,
  Heart,
  LockKeyhole,
  Swords,
  Target,
} from "lucide-react";
import type { JSX, ReactNode } from "react";
import type { Monster } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

function MonsterAttackStat({
  monster,
}: {
  readonly monster: Monster;
}): JSX.Element {
  return (
    <div>
      <dt>{FIGHTS_COPY.attackLabel}</dt>
      <dd>
        {FIGHTS_COPY.attackRules(monster).map((rule) => (
          <p key={rule}>{rule}</p>
        ))}
      </dd>
    </div>
  );
}

function MonsterAttacks({
  monster,
  nightly = false,
}: {
  readonly monster: Monster;
  readonly nightly?: boolean;
}): JSX.Element {
  let missed = FIGHTS_COPY.attack(monster.missedRecurring);
  let bite = FIGHTS_COPY.bite(monster.bite);
  let shortfall: string = FIGHTS_COPY.wordShortfallDamage;
  if (monster.wordShortfall?.attack !== undefined) {
    shortfall = FIGHTS_COPY.upTo(monster.wordShortfall.attack);
  }
  if (nightly === true) {
    missed = FIGHTS_COPY.missedRecurring(monster.missedRecurring);
    bite = FIGHTS_COPY.nightly(bite);
    if (monster.wordShortfall?.attack !== undefined) {
      shortfall = FIGHTS_COPY.nightly(shortfall);
    }
  }
  return (
    <>
      {monster.missedRecurring > 0 && (
        <span className="fight-stat fight-damage">
          <Swords aria-hidden="true" />
          {missed}
        </span>
      )}
      {monster.bite > 0 && (
        <span className="fight-stat fight-damage">
          <Swords aria-hidden="true" />
          {bite}
        </span>
      )}
      {monster.wordShortfall !== undefined && (
        <>
          {nightly === true && (
            <span className="fight-stat">
              <Target aria-hidden="true" />
              {FIGHTS_COPY.wordsPerDay(monster.wordShortfall.goal)}
            </span>
          )}
          <span className="fight-stat fight-damage">
            <Swords aria-hidden="true" />
            {shortfall}
          </span>
        </>
      )}
    </>
  );
}

function MonsterBadge({ monster }: { readonly monster: Monster }): JSX.Element {
  return (
    <span aria-hidden="true" className="monster-badge">
      <span className="monster-badge-art" data-drawing={monster.badge} />
    </span>
  );
}

function MonsterStats({
  monster,
  children,
}: {
  readonly monster: Monster;
  readonly children?: ReactNode;
}): JSX.Element {
  let PointsIcon = Heart;
  if (FIGHTS_COPY.countsWords(monster)) {
    PointsIcon = Feather;
  }
  return (
    <div className="fight-stats">
      <span className="fight-stat fight-hit-by">
        <Crosshair aria-hidden="true" />
        {FIGHTS_COPY.hitBy(monster)}
      </span>
      <MonsterAttacks monster={monster} nightly={true} />
      <span className="fight-stat fight-damage">
        <PointsIcon aria-hidden="true" />
        {FIGHTS_COPY.capacity(monster)}
      </span>
      {monster.fightDays !== undefined && (
        <span className="fight-stat">
          <Clock aria-hidden="true" />
          {FIGHTS_COPY.dayCount(monster.fightDays)}
        </span>
      )}
      {children}
    </div>
  );
}

// The monster's name beside the drawing gives it its meaning.
function MonsterArt({ monster }: { readonly monster: Monster }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="monster-art"
      data-monster={monster.id}
    />
  );
}

function MonsterMedallion({
  monster,
  small = false,
  showBadge = true,
}: {
  readonly monster: Monster;
  readonly small?: boolean;
  readonly showBadge?: boolean;
}): JSX.Element {
  return (
    <span className="monster-medallion" data-small={small}>
      <MonsterArt monster={monster} />
      {showBadge === true && <MonsterBadge monster={monster} />}
    </span>
  );
}

function MonsterDetails({
  monster,
}: {
  readonly monster: Monster;
}): JSX.Element {
  return (
    <div className="min-w-0">
      <div className="fight-monster-heading">
        <h3 className="fight-monster">{monster.name}</h3>
      </div>
      {monster.line !== "" && <p className="fight-line">{monster.line}</p>}
      <MonsterStats monster={monster} />
    </div>
  );
}

function UnlockCircle({ circle }: { readonly circle: number }): JSX.Element {
  return (
    <span className="fight-stat">
      <LockKeyhole aria-hidden="true" />
      {FIGHTS_COPY.circle(circle)}
    </span>
  );
}

export {
  MonsterArt,
  MonsterAttackStat,
  MonsterAttacks,
  MonsterBadge,
  MonsterDetails,
  MonsterMedallion,
  MonsterStats,
  UnlockCircle,
};
