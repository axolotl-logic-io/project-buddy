/// <reference types="vite/client" />
// Every monster has a drawing in public/monsters/ that the licence notice
// Credits links to names, and a style rule that shows it, and every file
// there is a monster or badge drawing.

import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { BADGE_MASK, MONSTER_MASK } from "@/components/monster-art-classes.ts";
import { ACTIVE_MONSTERS, MONSTERS } from "@/fights/monsters.ts";

const FILES: readonly string[] = Object.keys(
  import.meta.glob("/public/monsters/*", { query: "?url", import: "default" }),
).map((path) => path.slice("/public".length));
const ART = import.meta.glob<string>("/public/monsters/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});
const LICENSE: string = Object.values(
  import.meta.glob<string>("/public/licenses/monster-art.txt", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const STYLES: string = Object.values(
  import.meta.glob<string>("/src/app/globals.css", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const BADGES = new Set(MONSTERS.map(({ badge }) => badge));
const DRAWINGS: readonly string[] = [
  ...MONSTERS.map(({ id }) => `/monsters/${id}.svg`),
  ...Array.from(BADGES, (badge) => `/monsters/${badge}.svg`),
];

describe("the monster drawings", () => {
  test("include every monster and badge drawing in public/monsters/", () => {
    expect([...FILES].sort()).toStrictEqual([...DRAWINGS].sort());
  });

  test.each(ACTIVE_MONSTERS)("shows $name as a silhouette", async ({ id }) => {
    const { [`/public/monsters/${id}.svg`]: drawing } = ART;
    const { channels, isOpaque } = await sharp(Buffer.from(drawing ?? ""))
      .ensureAlpha()
      .stats();

    expect(channels.at(-1)?.max).toBeGreaterThan(0);
    expect(isOpaque).toBe(false);
  });

  test("are each named in the licence notice", () => {
    const unnamed = DRAWINGS.filter((file) => !LICENSE.includes(file));

    expect(unnamed).toStrictEqual([]);
    expect(LICENSE).toContain("https://creativecommons.org/licenses/by/3.0/");
  });

  test.each(MONSTERS)(
    "shows $name using its registered masks",
    ({ id, badge }) => {
      expect(MONSTER_MASK[id]).toBe(`mask-(--mask-${id})`);
      expect(BADGE_MASK[badge]).toBe(`mask-(--mask-${badge})`);
      expect(STYLES).toContain(`--mask-${id}: url("/monsters/${id}.svg");`);
      expect(STYLES).toContain(
        `--mask-${badge}: url("/monsters/${badge}.svg");`,
      );
    },
  );
});
