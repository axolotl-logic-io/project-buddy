import type { Monster, MonsterId } from "@/fights/monsters.ts";

export const MONSTER_MASK: Readonly<Record<MonsterId, string>> = {
  skeleton: "mask-(--mask-skeleton)",
  ghoul: "mask-(--mask-ghoul)",
  draugr: "mask-(--mask-draugr)",
  revenant: "mask-(--mask-revenant)",
  wraith: "mask-(--mask-wraith)",
  lich: "mask-(--mask-lich)",
  "snooze-imp": "mask-(--mask-snooze-imp)",
  "burnout-wisp": "mask-(--mask-burnout-wisp)",
  "clutter-gnome": "mask-(--mask-clutter-gnome)",
  "someday-spectre": "mask-(--mask-someday-spectre)",
  "blank-book": "mask-(--mask-blank-book)",
  "lapse-crawler": "mask-(--mask-lapse-crawler)",
  "backlog-wyvern": "mask-(--mask-backlog-wyvern)",
  "busywork-hydra": "mask-(--mask-busywork-hydra)",
  "heel-hound": "mask-(--mask-heel-hound)",
  "spine-beetle": "mask-(--mask-spine-beetle)",
  "page-worm": "mask-(--mask-page-worm)",
  "ink-kraken": "mask-(--mask-ink-kraken)",
};

export const BADGE_MASK: Readonly<Record<Monster["badge"], string>> = {
  "alarm-clock": "mask-(--mask-alarm-clock)",
  sprint: "mask-(--mask-sprint)",
  "quill-ink": "mask-(--mask-quill-ink)",
};

export const MONSTER_INK = "text-monster-ink bg-monster-portrait";
