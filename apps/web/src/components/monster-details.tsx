import {
  Clock,
  Crosshair,
  Feather,
  Heart,
  LockKeyhole,
  Swords,
} from "lucide-react";
import type { JSX, ReactNode } from "react";
import { FIGHT_STAT_CLASSES } from "@/components/fight-classes.ts";
import { MonsterArt } from "@/components/monster-art.tsx";
import { BADGE_MASK } from "@/components/monster-art-classes.ts";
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
        <span
          className={`${FIGHT_STAT_CLASSES} in-data-locked:text-inherit text-health`}
          key={rule}
        >
          <Swords aria-hidden="true" />
          {rule}
        </span>
      ))}
    </>
  );
}

function MonsterBadge({ monster }: { readonly monster: Monster }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="absolute -end-1 -bottom-1 grid in-data-[small=true]:size-4 size-5 place-items-center rounded-full border border-line bg-surface text-foreground"
    >
      <span
        className={`mask-contain mask-center mask-no-repeat size-3/4 supports-[mask:none]:block supports-[mask:none]:bg-current ${BADGE_MASK[monster.badge]}`}
        data-drawing={monster.badge}
      />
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
    <div className="flex flex-wrap gap-x-3 gap-y-0.5">
      <span
        className={`${FIGHT_STAT_CLASSES} w-full in-data-locked:text-inherit text-foreground`}
      >
        <Crosshair aria-hidden="true" />
        {FIGHTS_COPY.hitBy(monster)}
      </span>
      <MonsterAttacks monster={monster} />
      <span
        className={`${FIGHT_STAT_CLASSES} in-data-locked:text-inherit text-health`}
      >
        <PointsIcon aria-hidden="true" />
        {FIGHTS_COPY.capacity(monster)}
      </span>
      {monster.fightDays !== undefined && (
        <span
          className={`${FIGHT_STAT_CLASSES} in-data-locked:text-inherit text-muted`}
        >
          <Clock aria-hidden="true" />
          {FIGHTS_COPY.dayCount(monster.fightDays)}
        </span>
      )}
      {children}
    </div>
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
    <span
      className="relative block size-13 shrink-0 rounded-full border-line border-medallion bg-background p-2 text-foreground data-[small=true]:size-8 data-[small=true]:border data-[small=true]:border-line/45 data-[small=true]:p-1.5 data-[small=true]:opacity-50"
      data-small={small}
    >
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
        <h3 className="font-heading font-semibold text-base">{monster.name}</h3>
      </div>
      {monster.line !== "" && (
        <p className="wrap-anywhere mt-0.5 mb-1.5">{monster.line}</p>
      )}
      <MonsterStats monster={monster} />
    </div>
  );
}

function UnlockCircle({ circle }: { readonly circle: number }): JSX.Element {
  return (
    <span
      className={`${FIGHT_STAT_CLASSES} in-data-locked:text-inherit text-muted`}
    >
      <LockKeyhole aria-hidden="true" />
      {FIGHTS_COPY.circle(circle)}
    </span>
  );
}

export {
  MonsterAttackStat,
  MonsterAttacks,
  MonsterBadge,
  MonsterDetails,
  MonsterMedallion,
  MonsterStats,
  UnlockCircle,
};
