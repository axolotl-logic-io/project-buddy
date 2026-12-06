// The header's trail for each path: the Timer's public trails, Home and
// the signed-in sections, with Quests, the Grimoire and the Timer under
// Home, and what a quest, list or rite page's crumb names and whether it
// renames. The Grimoire has a trail only for a user who turned on Rites. The
// stores are stand-ins, so a foreign or unknown id reads as missing, as the
// acting-user stores answer it.

import { describe, expect, test, vi } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import {
  headerBreadcrumbs,
  publicBreadcrumbs,
} from "@/components/header-breadcrumbs.ts";
import { parseUserId } from "@/ids.ts";
import { LIST_ID } from "@/lists/list.ts";
import type { List } from "@/lists/list-store.ts";
import { QUEST_STATUSES } from "@/quests/quest-status.ts";
import type { Quest } from "@/quests/store.ts";
import { BUILT_IN_RITES } from "@/rites/rite.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

const MORNINGS_ID = questIdFixture("006b3300-e390-4fc8-b13c-5ff46ebf9400");
const MORNINGS: Quest = {
  id: MORNINGS_ID,
  name: "Mornings",
  createdAt: new Date("2026-10-09T12:00:00Z"),
  status: "active",
  statusRevision: 0,
  life: false,
  sharing: { kind: "private" },
};

const CHORES: List = {
  id: LIST_ID.parse("4c1c0f2e-5f5a-4a49-9c51-3b0c8f6a2d10"),
  position: 0,
  name: "Chores",
  type: "task",
  version: 1,
};
const READING: List = {
  id: LIST_ID.parse("9f0e2c44-1d2b-4e8a-a7c3-6b5d4e3f2a19"),
  position: 1,
  name: "Reading",
  type: "zotero-collection",
  version: 1,
};

const stores = vi.hoisted(() => ({
  getQuest: vi.fn<typeof import("@/quests/store.ts").getQuest>(),
  readLists: vi.fn<typeof import("@/lists/list-store.ts").readLists>(),
  readRite: vi.fn<typeof import("@/rites/rite-store.ts").readRite>(),
}));
vi.mock(import("@/quests/store.ts"), () => ({ getQuest: stores.getQuest }));
vi.mock(import("@/lists/list-store.ts"), () => ({
  readLists: stores.readLists,
}));
vi.mock(import("@/rites/rite-store.ts"), () => ({ readRite: stores.readRite }));
// A timer link's trail waits for the request, which a unit test has none of.
vi.mock(import("next/server"), () => ({
  connection: (): Promise<void> => Promise.resolve(),
}));

const USER = parseUserId("00000000-0000-4000-8000-000000000001");

// The fixture user, signed in, with Rites on unless ritesEnabled says.
function signedIn(
  ritesEnabled = true,
): Pick<User, "id" | "role" | "ritesEnabled"> {
  if (USER === undefined) {
    throw new Error("Invalid fixture user");
  }
  return { id: USER, role: "user", ritesEnabled };
}

const MEMBER = signedIn();
const HOME = { label: "Home", href: "/" };
const QUESTS = { label: "Quests", href: "/quests" };
// A schedule that started at the Unix epoch, so it is running now.
const RUNNING = ["timer", "25", "15", "0"];
const DAY_MS = 86_400_000;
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
    { section: "quests", label: "Quests" },
    { section: "grimoire", label: "Grimoire" },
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

  test("a timer link whose start is still ahead carries no schedule", async () => {
    const now = new Date("2026-03-10T12:00:00Z");
    const later = String(now.getTime() + DAY_MS);

    await expect(
      headerBreadcrumbs(MEMBER, ["timer", "25", "15", later], {
        clock: () => now,
      }),
    ).resolves.toStrictEqual([
      HOME,
      { label: "Timer", href: "/timer" },
      { label: "Work 25 · Break 15" },
    ]);
  });

  test("a signed-out visitor gets the Timer's trails and no other", async () => {
    await expect(publicBreadcrumbs(["timer"])).resolves.toStrictEqual([
      { label: "Timer" },
    ]);
    await expect(publicBreadcrumbs(RUNNING)).resolves.toStrictEqual(
      RUNNING_TRAIL,
    );
    await expect(
      publicBreadcrumbs(["timer", "x", "y", "z"]),
    ).resolves.toStrictEqual([
      { label: "Timer", href: "/timer" },
      { label: "Unknown timer" },
    ]);
    await expect(
      Promise.all(
        [["quests"], ["quests", "x"], [], ["grimoire"], ["settings"]].map(
          (path) => publicBreadcrumbs(path),
        ),
      ),
    ).resolves.toStrictEqual([[], [], [], [], []]);
    expect(stores.getQuest).not.toHaveBeenCalled();
    expect(stores.readRite).not.toHaveBeenCalled();
  });

  test.each(QUEST_STATUSES)(
    "a %s quest's crumb names the quest",
    async (status) => {
      stores.getQuest.mockResolvedValue({ ...MORNINGS, status });

      await expect(
        headerBreadcrumbs(MEMBER, ["quests", MORNINGS_ID]),
      ).resolves.toStrictEqual([
        HOME,
        QUESTS,
        {
          label: "Mornings",
          rename: { kind: "quest", id: MORNINGS_ID, name: "Mornings" },
        },
      ]);
      expect(stores.getQuest).toHaveBeenCalledWith(USER, MORNINGS_ID);
    },
  );

  test("a list's crumb names the list under its quest and renames the list", async () => {
    stores.getQuest.mockResolvedValue(MORNINGS);
    stores.readLists.mockResolvedValue([CHORES, READING]);

    await expect(
      headerBreadcrumbs(MEMBER, ["quests", MORNINGS_ID], {
        section: CHORES.id,
      }),
    ).resolves.toStrictEqual([
      HOME,
      QUESTS,
      { label: "Mornings", href: `/quests/${MORNINGS_ID}` },
      {
        label: "Chores",
        rename: {
          kind: "list",
          questId: MORNINGS_ID,
          id: CHORES.id,
          name: "Chores",
        },
      },
    ]);
    expect(stores.readLists).toHaveBeenCalledWith(USER, MORNINGS_ID);
  });

  test("a Zotero collection's crumb has no pencil", async () => {
    stores.getQuest.mockResolvedValue(MORNINGS);
    stores.readLists.mockResolvedValue([CHORES, READING]);

    await expect(
      headerBreadcrumbs(MEMBER, ["quests", MORNINGS_ID], {
        section: READING.id,
      }),
    ).resolves.toStrictEqual([
      HOME,
      QUESTS,
      { label: "Mornings", href: `/quests/${MORNINGS_ID}` },
      { label: "Reading" },
    ]);
  });

  test("the Badlands for a quest sits under that quest", async () => {
    stores.getQuest.mockResolvedValue(MORNINGS);

    await expect(
      headerBreadcrumbs(MEMBER, ["badlands"], { quest: MORNINGS_ID }),
    ).resolves.toStrictEqual([
      HOME,
      QUESTS,
      { label: "Mornings", href: `/quests/${MORNINGS_ID}` },
      { label: "Badlands" },
    ]);
    expect(stores.getQuest).toHaveBeenCalledWith(USER, MORNINGS_ID);
  });

  test("the Badlands for a foreign or unknown quest sits under Home", async () => {
    stores.getQuest.mockResolvedValue(undefined);

    await expect(
      headerBreadcrumbs(MEMBER, ["badlands"], { quest: "foreign" }),
    ).resolves.toStrictEqual([HOME, { label: "Badlands" }]);
  });

  test("a rite leads to Home and the Grimoire, and a new rite is named New rite", async () => {
    const brainstorm = BUILT_IN_RITES.find(({ id }) => id === "brainstorm");
    requireTestCondition(
      brainstorm !== undefined,
      "Missing built-in rite Brainstorm",
    );
    stores.readRite.mockResolvedValue(brainstorm);

    await expect(
      headerBreadcrumbs(MEMBER, ["grimoire", "brainstorm"]),
    ).resolves.toStrictEqual([
      HOME,
      { label: "Grimoire", href: "/grimoire" },
      { label: "Brainstorm" },
    ]);
    expect(stores.readRite).toHaveBeenCalledWith(USER, "brainstorm", true);
    await expect(
      headerBreadcrumbs(MEMBER, ["grimoire", "new"]),
    ).resolves.toStrictEqual([
      HOME,
      { label: "Grimoire", href: "/grimoire" },
      { label: "New rite" },
    ]);
  });

  test("gives the Grimoire no trail to a user who hasn't turned on Rites", async () => {
    const brainstorm = BUILT_IN_RITES.find(({ id }) => id === "brainstorm");
    requireTestCondition(
      brainstorm !== undefined,
      "Missing built-in rite Brainstorm",
    );
    stores.readRite.mockResolvedValue(brainstorm);
    const withoutRites = signedIn(false);

    const trails = await Promise.all(
      [["grimoire"], ["grimoire", "brainstorm"], ["grimoire", "new"]].map(
        (path) => headerBreadcrumbs(withoutRites, path),
      ),
    );

    expect(trails).toStrictEqual(trails.map(() => []));
  });

  test("exposes no private name or parent for foreign or unknown ids", async () => {
    stores.getQuest.mockResolvedValue(undefined);
    stores.readRite.mockResolvedValue(undefined);
    const trails = await Promise.all(
      ["quests", "grimoire", "profile", "settings", "missing"].map((section) =>
        headerBreadcrumbs(MEMBER, [section, "foreign"]),
      ),
    );

    expect(trails).toStrictEqual(trails.map(() => []));
    expect(stores.getQuest).toHaveBeenCalledWith(USER, "foreign");
    expect(stores.readRite).toHaveBeenCalledWith(USER, "foreign", true);
    await expect(headerBreadcrumbs(MEMBER, ["missing"])).resolves.toStrictEqual(
      [],
    );
  });

  test("quest subpages and deeper paths have no trail", async () => {
    await expect(
      headerBreadcrumbs(MEMBER, ["quests", "quest", "memory"]),
    ).resolves.toStrictEqual([]);
    await expect(
      headerBreadcrumbs(MEMBER, ["grimoire", "brainstorm", "edit"]),
    ).resolves.toStrictEqual([]);
    expect(stores.getQuest).not.toHaveBeenCalled();
  });
});
