// Tests for public Timer and signed-in trails. The quest and scroll stores
// return the same values an acting user would see.

import { describe, expect, test, vi } from "vitest";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import {
  headerBreadcrumbs,
  publicBreadcrumbs,
} from "@/server/views/site/header-breadcrumbs.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import { parseUserId, type UserId } from "@/shared/domain/ids.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../support/id-fixtures.ts";

const MORNINGS_ID = grimoireIdFixture("006b3300-e390-4fc8-b13c-5ff46ebf9400");
const MORNINGS: Grimoire = {
  id: MORNINGS_ID,
  name: "Mornings",
  createdAt: new Date("2026-10-09T12:00:00Z"),
  status: "active",
  life: false,
  sharing: { kind: "private" },
};

const CHORES: Passage = {
  id: PASSAGE_ID.parse("4c1c0f2e-5f5a-4a49-9c51-3b0c8f6a2d10"),
  position: 0,
  name: "Chores",
  type: "task",
  version: 1,
};
const READING: Passage = {
  id: PASSAGE_ID.parse("9f0e2c44-1d2b-4e8a-a7c3-6b5d4e3f2a19"),
  position: 1,
  name: "Reading",
  type: "zotero-collection",
  version: 1,
};

const stores = vi.hoisted(() => ({
  getGrimoire:
    vi.fn<
      typeof import("@/server/reads/grimoires/grimoire-reads.ts").getGrimoire
    >(),
  readGrimoirePassage:
    vi.fn<
      typeof import("@/server/reads/passages/passage-reads.ts").readGrimoirePassage
    >(),
}));
vi.mock(import("@/server/reads/grimoires/grimoire-reads.ts"), () => ({
  getGrimoire: stores.getGrimoire,
}));
vi.mock(import("@/server/reads/passages/passage-reads.ts"), () => ({
  readGrimoirePassage: stores.readGrimoirePassage,
}));
const USER = parseUserId("00000000-0000-4000-8000-000000000001");

function signedIn(): { readonly id: UserId } {
  if (USER === undefined) {
    throw new Error("Invalid fixture user");
  }
  return { id: USER };
}

const MEMBER = signedIn();
const HOME = { label: "Home", href: "/" };
const GRIMOIRES = { label: "Library", href: "/library" };
// A schedule that started at the Unix epoch, so it is running now.
const RUNNING = ["timer", "25", "15", "0"];
const RUNNING_TRAIL = [
  { label: "Timer", href: "/timer" },
  {
    label: "Work 25 · Break 15",
    timer: { workMinutes: 25, breakMinutes: 15, startMs: 0 },
  },
];

describe("header breadcrumbs", () => {
  test("uses Home as the root", async () => {
    await expect(headerBreadcrumbs(MEMBER, [])).resolves.toStrictEqual([
      { label: "Home" },
    ]);
  });

  test.each([
    { section: "library", label: "Library" },
    { section: "timer", label: "Timer" },
  ])("$label sits under Home", async ({ section, label }) => {
    await expect(headerBreadcrumbs(MEMBER, [section])).resolves.toStrictEqual([
      HOME,
      { label },
    ]);
  });

  test.each([
    { section: "profile", label: "Profile" },
    { section: "settings", label: "Settings" },
  ])("$label is a top-level destination", async ({ section, label }) => {
    await expect(headerBreadcrumbs(MEMBER, [section])).resolves.toStrictEqual([
      { label },
    ]);
  });

  test("a timer link sits under Home and Timer, named by its durations, and carries its running schedule", async () => {
    await expect(headerBreadcrumbs(MEMBER, RUNNING)).resolves.toStrictEqual([
      HOME,
      ...RUNNING_TRAIL,
    ]);
    await expect(
      headerBreadcrumbs(MEMBER, ["timer", "25", "0", "0"]),
    ).resolves.toStrictEqual([
      HOME,
      { label: "Timer", href: "/timer" },
      { label: "Unknown timer" },
    ]);
    await expect(
      headerBreadcrumbs(MEMBER, ["timer", "25"]),
    ).resolves.toStrictEqual([]);
  });

  test("a non-global schedule link carries no running timer", async () => {
    await expect(
      headerBreadcrumbs(MEMBER, ["timer", "25", "15", "1760000000000"]),
    ).resolves.toStrictEqual([
      HOME,
      { label: "Timer", href: "/timer" },
      { label: "Unknown timer" },
    ]);
  });

  test("a signed-out visitor gets the Timer's trails and no other", () => {
    expect(publicBreadcrumbs(["timer"])).toStrictEqual([{ label: "Timer" }]);
    expect(publicBreadcrumbs(RUNNING)).toStrictEqual(RUNNING_TRAIL);
    expect(publicBreadcrumbs(["timer", "x", "y", "z"])).toStrictEqual([
      { label: "Timer", href: "/timer" },
      { label: "Unknown timer" },
    ]);
    expect(
      [["library"], ["grimoires", "x"], [], ["settings"]].map((path) =>
        publicBreadcrumbs(path),
      ),
    ).toStrictEqual([[], [], [], []]);
    expect(stores.getGrimoire).not.toHaveBeenCalled();
  });

  test.each(quests.status.enumValues)(
    "a %s grimoire's Overview crumb carries its details",
    async (status) => {
      const grimoire = { ...MORNINGS, status };
      stores.getGrimoire.mockResolvedValue(grimoire);

      await expect(
        headerBreadcrumbs(MEMBER, ["grimoires", MORNINGS_ID]),
      ).resolves.toStrictEqual([
        HOME,
        GRIMOIRES,
        { label: "Mornings", overview: grimoire },
      ]);
      expect(stores.getGrimoire).toHaveBeenCalledWith(USER, MORNINGS_ID);
    },
  );

  test.each([CHORES, READING])(
    "a passage's breadcrumb names it under its grimoire",
    async (passage) => {
      stores.getGrimoire.mockResolvedValue(MORNINGS);
      stores.readGrimoirePassage.mockResolvedValue(passage);

      await expect(
        headerBreadcrumbs(MEMBER, ["grimoires", MORNINGS_ID], {
          section: passage.id,
        }),
      ).resolves.toStrictEqual([
        HOME,
        GRIMOIRES,
        { label: "Mornings", href: `/grimoires/${MORNINGS_ID}` },
        { label: passage.name },
      ]);
      expect(stores.readGrimoirePassage).toHaveBeenCalledWith(
        USER,
        MORNINGS_ID,
        passage.id,
      );
    },
  );

  test("shows Home as the parent of Badlands", async () => {
    await expect(
      headerBreadcrumbs(MEMBER, ["badlands"]),
    ).resolves.toStrictEqual([HOME, { label: "Badlands" }]);
  });

  test("exposes no private name or parent for foreign or unknown ids", async () => {
    stores.getGrimoire.mockResolvedValue(undefined);
    const trails = await Promise.all(
      ["grimoires", "profile", "settings", "missing"].map((section) =>
        headerBreadcrumbs(MEMBER, [section, "foreign"]),
      ),
    );

    expect(trails).toStrictEqual(trails.map(() => []));
    expect(stores.getGrimoire).toHaveBeenCalledWith(USER, "foreign");
    await expect(headerBreadcrumbs(MEMBER, ["missing"])).resolves.toStrictEqual(
      [],
    );
  });

  test("deeper grimoire paths have no trail", async () => {
    await expect(
      headerBreadcrumbs(MEMBER, ["grimoires", "grimoire", "notes"]),
    ).resolves.toStrictEqual([]);
    expect(stores.getGrimoire).not.toHaveBeenCalled();
  });
});
