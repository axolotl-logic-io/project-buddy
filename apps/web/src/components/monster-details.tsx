import {
  Clock,
  Crosshair,
  Feather,
  Heart,
  LockKeyhole,
  Swords,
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
}: {
  readonly monster: Monster;
}): JSX.Element {
  return (
    <>
      {FIGHTS_COPY.attackRules(monster).map((rule) => (
        <span className="fight-stat fight-damage" key={rule}>
          <Swords aria-hidden="true" />
          {rule}
        </span>
      ))}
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
      <MonsterAttacks monster={monster} />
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
