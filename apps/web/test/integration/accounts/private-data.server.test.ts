// use_case_private_data and use_case_grimoire_member_access against the test
// database. On the pages, another user's quest page is not found, exactly
// as an unknown id's is, and Quests lists each user only the quests open to
// them. Below the pages, one shared quest is tried by each of the five
// roles: its owner, an accepted member, a pending invitee, a removed member
// and a stranger. The access predicates of src/server/infrastructure/db/owner-scope.ts open
// its rows to the owner and the member alone, and the stores and Server
// Actions built on them let the owner and the member read and change it,
// while the other three read nothing and change nothing.

import { and, eq, type SQL } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { savePassageAction } from "@/actions/passages/passage-actions.ts";
import {
  listQuickAddGrimoires,
  saveQuickAdd,
} from "@/actions/passages/quick-add-actions.ts";
import { changeSpellAction } from "@/actions/passages/spell-actions.ts";
import { markTaskPeriodAction } from "@/actions/streaks/streak-actions.ts";
import {
  incrementTallyAction,
  setTallyDayAction,
} from "@/actions/tallies/tally-actions.ts";
import GrimoirePage from "@/app/grimoires/[grimoireId]/page.tsx";
import LibraryPage from "@/app/library/page.tsx";
import { getDb } from "@/server/infrastructure/db/client.ts";
import {
  checkOffInGrimoireOpenTo,
  eventOwnedBy,
  grimoireInvitationOpenTo,
  grimoireInvitationTo,
  grimoireMemberOpenTo,
  grimoireOpenTo,
  grimoireOwnedBy,
  grimoirePendingFor,
  passageChangeOpenTo,
  passageOpenTo,
  spellOpenTo,
  tallyDayOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { events } from "@/server/infrastructure/db/tables/events.ts";
import {
  grimoireInvitations,
  grimoireMembers,
} from "@/server/infrastructure/db/tables/grimoire-members.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { passageChanges } from "@/server/infrastructure/db/tables/passage-changes.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { tallyDays } from "@/server/infrastructure/db/tables/tallies.ts";
import { getGrimoire } from "@/server/reads/grimoires/grimoire-reads.ts";
import {
  readComingUp,
  readGrimoireToday,
} from "@/server/reads/passages/date-store.ts";
import {
  readGrimoirePassage,
  readPassages,
} from "@/server/reads/passages/passage-reads.ts";
import { readSpellsNow } from "@/server/reads/passages/spell-reads.ts";
import { readStreakGrimoires } from "@/server/reads/streaks/streak-reads.ts";
import { readGrimoireTallies } from "@/server/reads/tallies/tally-reads.ts";
import { readExperience } from "@/server/writes/experience/experience-store.ts";
import { removeFromGrimoire } from "@/server/writes/grimoires/membership-store.ts";
import { listGrimoires } from "@/server/writes/grimoires/store.ts";
import { writePassageContents } from "@/server/writes/passages/spell-store.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import type { SpellChange } from "@/shared/domain/passages/spell.ts";
import { localDate } from "@/shared/domain/streaks/streaks.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { QUICK_ADD_COPY } from "@/shared/presentation/copy/quick-add.ts";
import { TALLIES_COPY } from "@/shared/presentation/copy/tallies.ts";
import { inSiteFrame } from "../../../stories/fixtures/app/site-frame.fixture.tsx";
import { siteHeaderAt } from "../../../stories/fixtures/app/site-header.fixture.tsx";
import {
  addInvitee,
  addMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { grimoireIdFixture } from "../../support/id-fixtures.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { grimoireShowsNotFound } from "../grimoires/missing-grimoire-test-kit.tsx";
import { formOf } from "../test-database/form-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

// Quests' finder searches through the router, which a page rendered to
// HTML here has none of.
vi.mock(import("next/navigation"), async (importOriginal) => {
  const { useRouter } = await import("../components/router-test-kit.ts");
  return { ...(await importOriginal()), useRouter };
});

// The grimoire page and its site header, as HTML for the signed-in user.
async function grimoirePageHtml(grimoireId: string): Promise<string> {
  const [page, header] = await Promise.all([
    GrimoirePage({
      params: Promise.resolve({ grimoireId }),
      searchParams: Promise.resolve({}),
    }),
    siteHeaderAt(["grimoires", grimoireId]),
  ]);
  return renderToStaticMarkup(await inSiteFrame(page, header));
}

// The signed-in user's Quests page, as HTML.
async function grimoiresHtml(): Promise<string> {
  return renderToStaticMarkup(
    await LibraryPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({ view: "all" }),
    }),
  );
}

// The names of the quests that the HTML holds.
function grimoiresIn(html: string, list: readonly Grimoire[]): string[] {
  return list.flatMap(({ name }) => {
    if (html.includes(name)) {
      return [name];
    }
    return [];
  });
}

describe("use_case_private_data", () => {
  test("another user's grimoire page can't be found", async () => {
    const { her, herData, other } = await twoUsers();
    const hers = await herData.quest("Her den");
    await signIn(other);

    await expect(grimoireShowsNotFound(grimoireIdFixture())).resolves.toBe(
      true,
    );
    await expect(grimoireShowsNotFound(hers.id)).resolves.toBe(true);
    await expect(grimoirePageHtml(hers.id)).resolves.not.toContain(hers.name);

    await signIn(her);

    await expect(grimoirePageHtml(hers.id)).resolves.toContain(hers.name);
  });

  test("each sees only their own quests", async () => {
    const { herData, other, otherData } = await twoUsers();
    const both = [
      await herData.quest("Glaze notes"),
      await otherData.quest("Evening sketches"),
    ];
    const [hers, theirs] = both.map(({ name }) => name);

    expect(grimoiresIn(await grimoiresHtml(), both)).toStrictEqual([hers]);

    await signIn(other);

    expect(grimoiresIn(await grimoiresHtml(), both)).toStrictEqual([theirs]);
  });
});

// The five ways a user can stand toward a quest.
const ROLES = [
  "owner",
  "member",
  "pending invitee",
  "removed member",
  "stranger",
] as const;
type Role = (typeof ROLES)[number];

// The roles the quest is closed to.
const OUTSIDERS = ["pending invitee", "removed member", "stranger"] as const;

// The owner's quest shared with a member, with a pending invitee and a
// removed member, and a stranger beside it: two tasks in its Tasks list,
// the change version of the second, a spell the removed member added to
// Ideas before their removal, and the member's
// check-off of the first task.
async function sharedGrimoire(): Promise<{
  readonly users: Readonly<Record<Role, User>>;
  readonly quest: Grimoire;
  readonly otherGrimoire: Grimoire;
  readonly tasks: Awaited<ReturnType<typeof readPassages>>[number];
  readonly ideas: Awaited<ReturnType<typeof readPassages>>[number];
  readonly first: Awaited<ReturnType<typeof readSpellsNow>>[number];
  readonly second: Awaited<ReturnType<typeof readSpellsNow>>[number];
  readonly version: number;
}> {
  const [owner, member, pending, removed, stranger] = await Promise.all(
    ROLES.map(() => testUser()),
  );
  if (
    owner === undefined ||
    member === undefined ||
    pending === undefined ||
    removed === undefined ||
    stranger === undefined
  ) {
    throw new Error("The users were not made");
  }
  const data = testData(owner);
  const [quest, otherGrimoire] = await Promise.all([
    data.quest("Kiln log"),
    data.quest("Glaze notes"),
  ]);
  await Promise.all([
    addMember(owner, quest.id, member),
    addMember(owner, quest.id, removed),
    addInvitee(owner, quest.id, pending),
  ]);
  const [tasks, ideas] = await readPassages(owner.id, quest.id);
  if (tasks === undefined || ideas === undefined) {
    throw new Error("The starting lists were not saved");
  }
  await writePassageContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Wedge clay",
  });
  const written = await writePassageContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Throw bowls",
  });
  const [first, second] = await readSpellsNow(owner.id, quest.id, tasks.id);
  if (
    written.result !== "saved" ||
    first === undefined ||
    second === undefined
  ) {
    throw new Error("The tasks were not saved");
  }
  const kept = await writePassageContents(removed.id, quest.id, ideas.id, {
    kind: "add",
    text: "Bisque first",
  });
  if (kept.result !== "saved") {
    throw new Error("The member's spell was not saved");
  }
  if (
    !(await removeFromGrimoire(owner.id, {
      questId: quest.id,
      person: removed.id,
    }))
  ) {
    throw new Error("The member was not removed");
  }
  // The test writes the member's check-off itself, so the tasks stay as
  // they are for the tests that change them.
  await getDb().insert(events).values({
    userId: member.id,
    event: "checking-off",
    questId: quest.id,
    source: "1",
  });
  // A day's total, written directly, so the lists stay as they are.
  await getDb()
    .insert(tallyDays)
    .values({
      questId: quest.id,
      listItemId: first.id,
      localDate: localDate(await testDatabaseTime(-1), "UTC"),
      total: "3",
    });
  return {
    users: {
      owner,
      member,
      "pending invitee": pending,
      "removed member": removed,
      stranger,
    },
    quest,
    otherGrimoire,
    tasks,
    ideas,
    first,
    second,
    version: written.version,
  };
}

type Shared = Awaited<ReturnType<typeof sharedGrimoire>>;

// Whether the query finds any row.
async function finds(rows: Promise<readonly unknown[]>): Promise<boolean> {
  return (await rows).length > 0;
}

// For each predicate, whether it opens the shared quest's rows of its table
// to the user.
function predicateProbes(
  shared: Shared,
): Readonly<Record<string, (user: UserId) => Promise<boolean>>> {
  const db = getDb();
  const { quest, otherGrimoire, tasks, first, users } = shared;
  function grimoireRow(
    id: Grimoire["id"],
    where: SQL | undefined,
  ): Promise<boolean> {
    return finds(
      db
        .select({ id: quests.id })
        .from(quests)
        .where(and(eq(quests.id, id), where)),
    );
  }
  return {
    grimoireOwnedBy: (user: UserId): Promise<boolean> =>
      grimoireRow(quest.id, grimoireOwnedBy(user)),
    grimoireOpenTo: (user: UserId): Promise<boolean> =>
      grimoireRow(quest.id, grimoireOpenTo(user)),
    "questOpenTo, the owner's other quest": (user: UserId): Promise<boolean> =>
      grimoireRow(otherGrimoire.id, grimoireOpenTo(user)),
    grimoirePendingFor: (user: UserId): Promise<boolean> =>
      grimoireRow(quest.id, grimoirePendingFor(user)),
    passageOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: passages.id })
          .from(passages)
          .where(and(eq(passages.questId, quest.id), passageOpenTo(user))),
      ),
    spellOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: spells.id })
          .from(spells)
          .where(and(eq(spells.questId, quest.id), spellOpenTo(user))),
      ),
    passageChangeOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: passageChanges.id })
          .from(passageChanges)
          .where(
            and(eq(passageChanges.listId, tasks.id), passageChangeOpenTo(user)),
          ),
      ),
    grimoireMemberOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: grimoireMembers.userId })
          .from(grimoireMembers)
          .where(
            and(
              eq(grimoireMembers.questId, quest.id),
              grimoireMemberOpenTo(user),
            ),
          ),
      ),
    grimoireInvitationOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: grimoireInvitations.id })
          .from(grimoireInvitations)
          .where(
            and(
              eq(grimoireInvitations.questId, quest.id),
              grimoireInvitationOpenTo(user),
            ),
          ),
      ),
    grimoireInvitationTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: grimoireInvitations.id })
          .from(grimoireInvitations)
          .where(
            and(
              eq(grimoireInvitations.questId, quest.id),
              grimoireInvitationTo(user),
            ),
          ),
      ),
    // The member's check-off, which streaks read for everyone in the quest.
    checkOffInGrimoireOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: events.id })
          .from(events)
          .where(
            and(eq(events.questId, quest.id), checkOffInGrimoireOpenTo(user)),
          ),
      ),
    tallyDayOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: tallyDays.listItemId })
          .from(tallyDays)
          .where(and(eq(tallyDays.questId, quest.id), tallyDayOpenTo(user))),
      ),
    // The owner's event for adding the first task.
    eventOwnedBy: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: events.id })
          .from(events)
          .where(
            and(
              eq(events.questId, quest.id),
              eq(events.userId, users.owner.id),
              eq(events.source, first.id),
              eventOwnedBy(user),
            ),
          ),
      ),
  };
}

// Who each predicate opens the shared quest's rows to: the owner and
// accepted members, unless the predicate says otherwise.
const OPEN_TO_OWNER_AND_MEMBER: readonly Role[] = ["owner", "member"];
const EXPECTED_REACH: Readonly<Record<string, readonly Role[]>> = {
  grimoireOwnedBy: ["owner"],
  grimoireOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  "questOpenTo, the owner's other quest": ["owner"],
  grimoirePendingFor: ["pending invitee"],
  passageOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  spellOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  passageChangeOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  grimoireMemberOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  grimoireInvitationOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  grimoireInvitationTo: ["pending invitee"],
  checkOffInGrimoireOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  tallyDayOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  eventOwnedBy: ["owner"],
};

// Everything of the shared quest, as its owner reads it.
function ownerView(shared: Shared): Promise<unknown> {
  const { users, quest, tasks, ideas } = shared;
  const owner = users.owner.id;
  return Promise.all([
    getGrimoire(owner, quest.id),
    readPassages(owner, quest.id),
    readSpellsNow(owner, quest.id, tasks.id),
    readSpellsNow(owner, quest.id, ideas.id),
    readExperience(owner),
  ]);
}

// The List settings form for a list of the quest, or a new one.
function passageForm(shared: Shared, listId?: string): FormData {
  const form = formOf({
    questId: shared.quest.id,
    name: "Firings",
    type: "task",
  });
  if (listId !== undefined) {
    form.set("listId", listId);
  }
  return form;
}

describe("use_case_grimoire_member_access", () => {
  test("the access predicates open the quest to its owner and member alone", async () => {
    const shared = await sharedGrimoire();
    const probes = predicateProbes(shared);
    const reach = Object.fromEntries(
      await Promise.all(
        Object.entries(probes).map(
          async ([name, probe]): Promise<readonly [string, Role[]]> => {
            const opened = await Promise.all(
              ROLES.map(async (role) => ({
                role,
                open: await probe(shared.users[role].id),
              })),
            );
            return [
              name,
              opened.filter(({ open }) => open).map(({ role }) => role),
            ];
          },
        ),
      ),
    );

    expect(reach).toStrictEqual(EXPECTED_REACH);
    await expect(
      readSpellsNow(shared.users.owner.id, shared.quest.id, shared.ideas.id),
    ).resolves.toMatchObject([{ text: "Bisque first" }]);
  });

  test.each(OUTSIDERS)(
    "a %s reads nothing of the quest and changes nothing in it",
    async (role) => {
      const shared = await sharedGrimoire();
      const { quest, tasks, ideas, first, second, version } = shared;
      const outsider = shared.users[role];
      const before = await ownerView(shared);
      await signIn(outsider);

      await expect(
        Promise.all([
          listGrimoires(outsider.id),
          getGrimoire(outsider.id, quest.id),
          readPassages(outsider.id, quest.id),
          readSpellsNow(outsider.id, quest.id, tasks.id),
          readGrimoirePassage(outsider.id, quest.id, tasks.id),
          listQuickAddGrimoires(),
          readStreakGrimoires(outsider.id),
          readGrimoireTallies(outsider.id, quest.id),
          readGrimoireToday(outsider.id, quest.id),
          readComingUp(outsider.id),
        ]),
      ).resolves.toStrictEqual([
        [],
        undefined,
        [],
        [],
        undefined,
        [],
        [],
        undefined,
        undefined,
        [],
      ]);
      await expect(
        markTaskPeriodAction({
          questId: quest.id,
          date: localDate(await testDatabaseTime(-1), "UTC"),
          number: 1,
          done: true,
        }),
      ).resolves.toStrictEqual({
        kind: "problem",
        text: HOME_COPY.markUnavailable,
      });

      const tallyMissing = {
        kind: "problem",
        text: TALLIES_COPY.problems.missing,
      };

      await expect(
        incrementTallyAction({
          questId: quest.id,
          id: first.id,
          amount: "1",
        }),
      ).resolves.toStrictEqual(tallyMissing);
      await expect(
        setTallyDayAction({
          questId: quest.id,
          id: first.id,
          date: localDate(await testDatabaseTime(-1), "UTC"),
          total: "1",
        }),
      ).resolves.toStrictEqual(tallyMissing);

      const changes: readonly SpellChange[] = [
        { kind: "add", text: "Sweep the studio" },
        {
          kind: "edit",
          id: first.id,
          text: "Wedge porcelain",
          cadence: "daily",
        },
        { kind: "check", id: first.id, checkedOff: true },
        { kind: "move", id: first.id, destination: ideas.id },
        { kind: "place", id: second.id, before: first.id },
        { kind: "remove", id: second.id },
        { kind: "undo", version },
      ];

      await expect(
        Promise.all(
          changes.map((change) =>
            changeSpellAction({
              questId: quest.id,
              listId: tasks.id,
              change,
            }),
          ),
        ),
      ).resolves.toStrictEqual(
        changes.map(() => ({
          kind: "problem",
          text: PASSAGES_COPY.changeProblems.missing,
        })),
      );

      await expect(
        Promise.all([
          savePassageAction({}, passageForm(shared)),
          savePassageAction({}, passageForm(shared, tasks.id)),
        ]),
      ).resolves.toMatchObject([
        { error: PASSAGES_COPY.unavailable },
        { error: PASSAGES_COPY.unavailable },
      ]);
      await expect(
        saveQuickAdd({
          questId: quest.id,
          listId: tasks.id,
          text: "Order more cones",
        }),
      ).resolves.toStrictEqual({
        kind: "problem",
        text: QUICK_ADD_COPY.passageUnavailable,
      });

      await expect(ownerView(shared)).resolves.toStrictEqual(before);
    },
  );

  test.each(["owner", "member"] as const)(
    "the %s changes the quest's lists",
    async (role) => {
      const shared = await sharedGrimoire();
      const { quest, tasks, ideas, first, second } = shared;
      const user = shared.users[role];
      await signIn(user);

      expect((await listGrimoires(user.id)).map(({ id }) => id)).toContain(
        quest.id,
      );

      function change(body: SpellChange): ReturnType<typeof changeSpellAction> {
        return changeSpellAction({
          questId: quest.id,
          listId: tasks.id,
          change: body,
        });
      }
      const saved = { kind: "saved" };

      await expect(
        change({
          kind: "edit",
          id: first.id,
          text: "Wedge porcelain",
          cadence: "daily",
        }),
      ).resolves.toMatchObject(saved);
      await expect(
        change({ kind: "place", id: first.id, before: undefined }),
      ).resolves.toStrictEqual(saved);

      await expect(
        change({ kind: "move", id: second.id, destination: ideas.id }),
      ).resolves.toStrictEqual(saved);
      await expect(
        readSpellsNow(user.id, quest.id, tasks.id),
      ).resolves.toMatchObject([{ id: first.id, text: "Wedge porcelain" }]);
      await expect(
        readSpellsNow(user.id, quest.id, ideas.id),
      ).resolves.toMatchObject([
        { text: "Bisque first" },
        { id: second.id, text: second.text },
      ]);

      await expect(
        savePassageAction({}, passageForm(shared)),
      ).resolves.toStrictEqual({
        saved: true,
      });
      expect(
        (await readPassages(shared.users.owner.id, quest.id)).map(
          ({ name }) => name,
        ),
      ).toStrictEqual(["Tasks", "Ideas", "Firings"]);
    },
  );
});
