import { Clock, Heart, LockKeyhole, Swords } from "lucide-react";
import type { JSX, ReactNode } from "react";
import type { Monster } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

function Attack({ power }: { readonly power: number }): JSX.Element {
  return (
    <span className="fight-stat text-damage">
      <Swords aria-hidden="true" />
      {FIGHTS_COPY.attack(power)}
    </span>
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
}: {
  readonly monster: Monster;
  readonly small?: boolean;
}): JSX.Element {
  return (
    <span className="monster-medallion" data-small={small}>
      <MonsterArt monster={monster} />
    </span>
  );
}

function MonsterDetails({
  monster,
  action,
  slain,
}: {
  readonly monster: Monster;
  readonly action?: ReactNode;
  readonly slain?: number | undefined;
}): JSX.Element {
  return (
    <div className="min-w-0">
      <div className="fight-monster-heading">
        <h3 className="fight-monster">{monster.name}</h3>
        {action}
      </div>
      <p className="fight-line">{monster.line}</p>
      <div className="fight-stats">
        <Attack power={monster.attack} />
        <span className="fight-stat text-damage">
          <Heart aria-hidden="true" />
          {FIGHTS_COPY.hitPoints(monster.hitPoints)}
        </span>
        {monster.fightDays !== undefined && (
          <span className="fight-stat">
            <Clock aria-hidden="true" />
            {FIGHTS_COPY.timeLimit(monster.fightDays)}
          </span>
        )}
        {slain !== undefined && (
          <strong className="badlands-slain">{FIGHTS_COPY.slain(slain)}</strong>
        )}
      </div>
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

export { Attack, MonsterArt, MonsterDetails, MonsterMedallion, UnlockCircle };
