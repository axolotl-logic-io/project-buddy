import { Heart, LockKeyhole, Swords } from "lucide-react";
import type { JSX, ReactNode } from "react";
import type { Monster } from "@/fights/monsters.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";

function Attack({ power }: { readonly power: number }): JSX.Element {
  return (
    <span className="fight-stat">
      <Swords aria-hidden="true" />
      {FIGHTS_COPY.attack(power)}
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
        <span className="fight-stat">
          <Heart aria-hidden="true" />
          {FIGHTS_COPY.hitPoints(monster.hitPoints)}
        </span>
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

export { Attack, MonsterDetails, UnlockCircle };
