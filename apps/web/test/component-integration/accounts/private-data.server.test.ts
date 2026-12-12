// use_case_private_data and use_case_quest_member_access against the test
// database. On the pages, another user's quest page is not found, exactly
// as an unknown id's is, and Quests lists each user only the quests open to
// them. Below the pages, one shared quest is tried by each of the five
// roles: its owner, an accepted member, a pending invitee, a removed member
// and a stranger. The access predicates of src/accounts/owner-scope.ts open
// its rows to the owner and the member alone, and the stores and Server
// Actions built on them let the owner and the member read and change it,
// while the other three read nothing and change nothing.

import { and, eq, type SQL } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import {
  checkOffInQuestOpenTo,
  eventOwnedBy,
  listChangeOpenTo,
  listItemOpenTo,
  listOpenTo,
  questInvitationOpenTo,
  questInvitationTo,
  questMemberOpenTo,
  questOpenTo,
  questOwnedBy,
  questPendingFor,
  tallyDayOpenTo,
} from "@/accounts/owner-scope.ts";
import type { User } from "@/accounts/users-store.ts";
import QuestsPage from "@/app/(workspace)/quests/(list)/page.tsx";
import { QuestContent } from "@/app/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { getDb } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { listChanges } from "@/db/tables/list-changes.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { questInvitations, questMembers } from "@/db/tables/quest-members.ts";
import { quests } from "@/db/tables/quests.ts";
import { tallyDays } from "@/db/tables/tallies.ts";
import { readExperience } from "@/experience/experience-store.ts";
import type { UserId } from "@/ids.ts";
import { readComingUp, readQuestToday } from "@/lists/date-store.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists, readQuestList } from "@/lists/list-store.ts";
import { listQuickAddQuests, saveQuickAdd } from "@/lists/quick-add-actions.ts";
import { removeFromQuest } from "@/quests/membership-store.ts";
import { getQuest, listQuests, type Quest } from "@/quests/store.ts";
import { markTaskPeriodAction } from "@/streaks/streak-actions.ts";
import { readStreakQuests } from "@/streaks/streak-store.ts";
import { localDate } from "@/streaks/streaks.ts";
import {
  incrementTallyAction,
  setTallyDayAction,
} from "@/tallies/tally-actions.ts";
import { readQuestTallies } from "@/tallies/tally-store.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  addInvitee,
  addMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { questShowsNotFound } from "../quests/missing-quest-test-kit.tsx";
import { formOf } from "../test-database/form-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

// Quests' finder searches through the router, which a page rendered to
// HTML here has none of.
vi.mock(import("next/navigation"), async (importOriginal) => {
  const { useRouter } = await import("../components/router-test-kit.ts");
  return { ...(await importOriginal()), useRouter };
});

// What a page component is called with: its route's params, and no search
// parameters.
interface PageArgs<Params> {
  readonly params: Promise<Params>;
  readonly searchParams: Promise<Record<string, never>>;
}

function pageArgs<Params>(params: Params): PageArgs<Params> {
  return { params: Promise.resolve(params), searchParams: Promise.resolve({}) };
}

// The signed-in user's page of the quest, as HTML.
async function questPageHtml(questId: string): Promise<string> {
  return renderToStaticMarkup(await QuestContent(pageArgs({ questId })));
}

// The signed-in user's Quests page, as HTML.
async function questsHtml(): Promise<string> {
  return renderToStaticMarkup(
    await QuestsPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({ view: "all" }),
    }),
  );
}

// The names of the quests that the HTML holds.
function questsIn(html: string, list: readonly Quest[]): string[] {
  return list.flatMap(({ name }) => {
    if (html.includes(name)) {
      return [name];
    }
    return [];
  });
}

describe("use_case_private_data", () => {
  test("another user's quest page can't be found", async () => {
    const { her, herData, other } = await twoUsers();
    const hers = await herData.quest("Her den");
    await signIn(other);

    await expect(questShowsNotFound(questIdFixture())).resolves.toBe(true);
    await expect(questShowsNotFound(hers.id)).resolves.toBe(true);

    await signIn(her);

    await expect(questPageHtml(hers.id)).resolves.toContain(hers.name);
  });

  test("each sees only their own quests", async () => {
    const { herData, other, otherData } = await twoUsers();
    const both = [
      await herData.quest("Glaze notes"),
      await otherData.quest("Evening sketches"),
    ];
    const [hers, theirs] = both.map(({ name }) => name);

    expect(questsIn(await questsHtml(), both)).toStrictEqual([hers]);

    await signIn(other);

    expect(questsIn(await questsHtml(), both)).toStrictEqual([theirs]);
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
// the change version of the second, an imprint the removed member added to
// Ideas before their removal, and the member's
// check-off of the first task.
async function sharedQuest(): Promise<{
  readonly users: Readonly<Record<Role, User>>;
  readonly quest: Quest;
  readonly otherQuest: Quest;
  readonly tasks: Awaited<ReturnType<typeof readLists>>[number];
  readonly ideas: Awaited<ReturnType<typeof readLists>>[number];
  readonly first: Awaited<ReturnType<typeof readListItemsNow>>[number];
  readonly second: Awaited<ReturnType<typeof readListItemsNow>>[number];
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
  const [quest, otherQuest] = await Promise.all([
    data.quest("Kiln log"),
    data.quest("Glaze notes"),
  ]);
  await Promise.all([
    addMember(owner, quest.id, member),
    addMember(owner, quest.id, removed),
    addInvitee(owner, quest.id, pending),
  ]);
  const [tasks, ideas] = await readLists(owner.id, quest.id);
  if (tasks === undefined || ideas === undefined) {
    throw new Error("The starting lists were not saved");
  }
  await writeListContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Wedge clay",
  });
  const written = await writeListContents(owner.id, quest.id, tasks.id, {
    kind: "add",
    text: "Throw bowls",
  });
  const [first, second] = await readListItemsNow(owner.id, quest.id, tasks.id);
  if (
    written.result !== "saved" ||
    first === undefined ||
    second === undefined
  ) {
    throw new Error("The tasks were not saved");
  }
  const kept = await writeListContents(removed.id, quest.id, ideas.id, {
    kind: "add",
    text: "Bisque first",
  });
  if (kept.result !== "saved") {
    throw new Error("The member's imprint was not saved");
  }
  if (
    !(await removeFromQuest(owner.id, {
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
    otherQuest,
    tasks,
    ideas,
    first,
    second,
    version: written.version,
  };
}

type Shared = Awaited<ReturnType<typeof sharedQuest>>;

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
  const { quest, otherQuest, tasks, first, users } = shared;
  function questRow(id: Quest["id"], where: SQL | undefined): Promise<boolean> {
    return finds(
      db
        .select({ id: quests.id })
        .from(quests)
        .where(and(eq(quests.id, id), where)),
    );
  }
  return {
    questOwnedBy: (user: UserId): Promise<boolean> =>
      questRow(quest.id, questOwnedBy(user)),
    questOpenTo: (user: UserId): Promise<boolean> =>
      questRow(quest.id, questOpenTo(user)),
    "questOpenTo, the owner's other quest": (user: UserId): Promise<boolean> =>
      questRow(otherQuest.id, questOpenTo(user)),
    questPendingFor: (user: UserId): Promise<boolean> =>
      questRow(quest.id, questPendingFor(user)),
    listOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: lists.id })
          .from(lists)
          .where(and(eq(lists.questId, quest.id), listOpenTo(user))),
      ),
    listItemOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: listItems.id })
          .from(listItems)
          .where(and(eq(listItems.questId, quest.id), listItemOpenTo(user))),
      ),
    listChangeOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: listChanges.id })
          .from(listChanges)
          .where(and(eq(listChanges.listId, tasks.id), listChangeOpenTo(user))),
      ),
    questMemberOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: questMembers.userId })
          .from(questMembers)
          .where(
            and(eq(questMembers.questId, quest.id), questMemberOpenTo(user)),
          ),
      ),
    questInvitationOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: questInvitations.id })
          .from(questInvitations)
          .where(
            and(
              eq(questInvitations.questId, quest.id),
              questInvitationOpenTo(user),
            ),
          ),
      ),
    questInvitationTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: questInvitations.id })
          .from(questInvitations)
          .where(
            and(
              eq(questInvitations.questId, quest.id),
              questInvitationTo(user),
            ),
          ),
      ),
    // The member's check-off, which streaks read for everyone in the quest.
    checkOffInQuestOpenTo: (user: UserId): Promise<boolean> =>
      finds(
        db
          .select({ id: events.id })
          .from(events)
          .where(
            and(eq(events.questId, quest.id), checkOffInQuestOpenTo(user)),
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
  questOwnedBy: ["owner"],
  questOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  "questOpenTo, the owner's other quest": ["owner"],
  questPendingFor: ["pending invitee"],
  listOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  listItemOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  listChangeOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  questMemberOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  questInvitationOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  questInvitationTo: ["pending invitee"],
  checkOffInQuestOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  tallyDayOpenTo: OPEN_TO_OWNER_AND_MEMBER,
  eventOwnedBy: ["owner"],
};

// Everything of the shared quest, as its owner reads it.
function ownerView(shared: Shared): Promise<unknown> {
  const { users, quest, tasks, ideas } = shared;
  const owner = users.owner.id;
  return Promise.all([
    getQuest(owner, quest.id),
    readLists(owner, quest.id),
    readListItemsNow(owner, quest.id, tasks.id),
    readListItemsNow(owner, quest.id, ideas.id),
    readExperience(owner),
  ]);
}

// The List settings form for a list of the quest, or a new one.
function listForm(shared: Shared, listId?: string): FormData {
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

describe("use_case_quest_member_access", () => {
  test("the access predicates open the quest to its owner and member alone", async () => {
    const shared = await sharedQuest();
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
      readListItemsNow(shared.users.owner.id, shared.quest.id, shared.ideas.id),
    ).resolves.toMatchObject([{ text: "Bisque first" }]);
  });

  test.each(OUTSIDERS)(
    "a %s reads nothing of the quest and changes nothing in it",
    async (role) => {
      const shared = await sharedQuest();
      const { quest, tasks, ideas, first, second, version } = shared;
      const outsider = shared.users[role];
      const before = await ownerView(shared);
      await signIn(outsider);

      await expect(
        Promise.all([
          listQuests(outsider.id),
          getQuest(outsider.id, quest.id),
          readLists(outsider.id, quest.id),
          readListItemsNow(outsider.id, quest.id, tasks.id),
          readQuestList(outsider.id, quest.id, tasks.id),
          listQuickAddQuests(),
          readStreakQuests(outsider.id),
          readQuestTallies(outsider.id, quest.id),
          readQuestToday(outsider.id, quest.id),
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

      const changes: readonly ListItemChange[] = [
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
            changeListItemAction({
              questId: quest.id,
              listId: tasks.id,
              change,
            }),
          ),
        ),
      ).resolves.toStrictEqual(
        changes.map(() => ({
          kind: "problem",
          text: LISTS_COPY.changeProblems.missing,
        })),
      );

      await expect(
        Promise.all([
          saveListAction({}, listForm(shared)),
          saveListAction({}, listForm(shared, tasks.id)),
        ]),
      ).resolves.toMatchObject([
        { error: LISTS_COPY.unavailable },
        { error: LISTS_COPY.unavailable },
      ]);
      await expect(
        saveQuickAdd({
          questId: quest.id,
          listId: tasks.id,
          text: "Order more cones",
        }),
      ).resolves.toStrictEqual({
        kind: "problem",
        text: QUICK_ADD_COPY.listUnavailable,
      });

      await expect(ownerView(shared)).resolves.toStrictEqual(before);
    },
  );

  test.each(["owner", "member"] as const)(
    "the %s changes the quest's lists",
    async (role) => {
      const shared = await sharedQuest();
      const { quest, tasks, ideas, first, second } = shared;
      const user = shared.users[role];
      await signIn(user);

      expect((await listQuests(user.id)).map(({ id }) => id)).toContain(
        quest.id,
      );

      function change(
        body: ListItemChange,
      ): ReturnType<typeof changeListItemAction> {
        return changeListItemAction({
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
      ).resolves.toMatchObject(saved);

      const moved = await change({
        kind: "move",
        id: second.id,
        destination: ideas.id,
      });
      requireTestCondition(
        moved.kind === "saved" && moved.historyRequest !== undefined,
        "The move offered no Undo",
      );
      const { historyRequest } = moved;

      await expect(change(historyRequest.change)).resolves.toMatchObject(saved);
      await expect(
        readListItemsNow(user.id, quest.id, tasks.id),
      ).resolves.toMatchObject([
        { id: second.id, taskNumber: second.taskNumber },
        { id: first.id, text: "Wedge porcelain" },
      ]);

      await expect(saveListAction({}, listForm(shared))).resolves.toStrictEqual(
        {
          saved: true,
        },
      );
      expect(
        (await readLists(shared.users.owner.id, quest.id)).map(
          ({ name }) => name,
        ),
      ).toStrictEqual(["Tasks", "Ideas", "Firings"]);
    },
  );
});
