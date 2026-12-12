import type { JSX } from "react";
import { ORNAMENT_MASK } from "@/components/ui/ornament-classes.ts";

const ORNAMENT_MASKS = {
  emblem:
    "size-(--orn-emblem-size) before:mask-(--orn-emblem) after:mask-(--orn-emblem-accent)",
  divider:
    "h-ornament-divider w-(--orn-divider-width) before:mask-(--orn-divider) after:mask-(--orn-divider-accent)",
  "top-left":
    "start-0 top-0 before:mask-(--orn-corner-tl) after:mask-(--orn-corner-accent-tl)",
  "top-right":
    "end-0 top-0 before:mask-(--orn-corner-tr) after:mask-(--orn-corner-accent-tr)",
  "bottom-left":
    "start-0 bottom-0 before:mask-(--orn-corner-bl) after:mask-(--orn-corner-accent-bl)",
  "bottom-right":
    "end-0 bottom-0 before:mask-(--orn-corner-br) after:mask-(--orn-corner-accent-br)",
};

function Ornament({
  kind,
}: {
  readonly kind: "emblem" | "divider";
}): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`relative hidden shrink-0 before:inset-0 after:inset-0 supports-[mask:none]:inline-block ${ORNAMENT_MASK} ${ORNAMENT_MASKS[kind]}`}
      data-ornament={kind}
    />
  );
}

type Corner = Exclude<keyof typeof ORNAMENT_MASKS, "emblem" | "divider">;

function CornerOrnament({ corner }: { readonly corner: Corner }): JSX.Element {
  return (
    <span
      className={`absolute size-(--frame-corner) before:inset-0 after:inset-0 ${ORNAMENT_MASK} ${ORNAMENT_MASKS[corner]}`}
      data-corner={corner}
    />
  );
}

export { CornerOrnament, Ornament };
