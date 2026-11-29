/// <reference types="vite/client" />
// Every sound effect the site plays is a file in public/sounds/ that the
// licence beside Credits names, so its credit can be checked, and every
// file there is one the site plays.
import { describe, expect, test } from "vitest";
import { SOUNDS } from "@/sounds/sound-effects.ts";

const FILES: readonly string[] = Object.keys(
  import.meta.glob("/public/sounds/*", { query: "?url", import: "default" }),
).map((path) => path.slice("/public".length));
const LICENSE: string = Object.values(
  import.meta.glob<string>("/public/licenses/retro-sound-effects.txt", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const PLAYED: readonly string[] = Object.values(SOUNDS).map(({ file }) => file);

describe("the sound effects", () => {
  test("are the files in public/sounds/, each played", () => {
    expect([...FILES].sort()).toEqual([...new Set(PLAYED)].sort());
  });

  test("each have their original name in the licence", () => {
    const unnamed = PLAYED.filter(
      (file) => !LICENSE.includes(`/${file.split("/").at(-1) ?? file}`),
    );
    expect(unnamed).toEqual([]);
    expect(LICENSE).toContain("CC0");
  });
});
