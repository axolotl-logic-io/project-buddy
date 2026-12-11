import type { JSX } from "react";
import { MONSTER_MASK } from "@/components/monster-art-classes.ts";
import type { Monster } from "@/fights/monsters.ts";

// The monster's name beside the drawing gives it its meaning.
function MonsterArt({
  monster,
  layout = "portrait",
  label,
}: {
  readonly monster: Pick<Monster, "id">;
  readonly layout?: "portrait" | "tile" | "feedback";
  readonly label?: string;
}): JSX.Element {
  let sizing = "size-full";
  if (layout === "tile") {
    sizing = "absolute inset-4 size-auto";
  } else if (layout === "feedback") {
    sizing = "size-3.5 shrink-0 max-fight-feedback:sr-only";
  }
  const className = `block mask-contain mask-center mask-no-repeat supports-[mask:none]:bg-current ${MONSTER_MASK[monster.id]} ${sizing}`;
  if (label !== undefined) {
    return (
      <span
        aria-label={label}
        className={className}
        data-monster={monster.id}
        role="img"
      />
    );
  }
  return (
    <span aria-hidden="true" className={className} data-monster={monster.id} />
  );
}

export { MonsterArt };
