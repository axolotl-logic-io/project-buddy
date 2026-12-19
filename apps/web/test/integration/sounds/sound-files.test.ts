/// <reference types="vite/client" />
// Every sound effect the site plays is a file in public/sounds/ that the
// licence notice Credits links to names, so its credit can be checked, and
// every file there is one the site plays.
import { describe, expect, test } from "vitest";
import { SOUNDS } from "@/client/features/sounds/sound-effects.ts";

const FILES: readonly string[] = Object.keys(
  import.meta.glob("/public/sounds/*", { query: "?url", import: "default" }),
).map((path) => path.slice("/public".length));
const LICENSE: string = Object.values(
  import.meta.glob<string>("/public/licenses/sound-effects.txt", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const PLAYED: readonly string[] = Object.values(SOUNDS).map(({ file }) => file);

describe("the sound effects", () => {
  test("are the files in public/sounds/, each played", () => {
    expect([...FILES].sort()).toStrictEqual([...new Set(PLAYED)].sort());
  });

  test("are each named in the licence notice", () => {
    const unnamed = PLAYED.filter((file) => !LICENSE.includes(file));

    expect(unnamed).toStrictEqual([]);
    expect(LICENSE).toContain("https://creativecommons.org/licenses/by/4.0/");
  });
});
