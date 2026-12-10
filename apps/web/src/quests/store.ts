// Quests, stored in Postgres. A quest is open to its owner and its
// accepted members (src/accounts/owner-scope.ts): every function takes the
// acting user first and reads only quests open to them. An id from outside the code, such as a
// route parameter, is looked up as a string; anything malformed, unknown or
// another user's is not found.

import { and, desc, eq, sql } from "drizzle-orm";
import { questOpenTo } from "@/accounts/owner-scope.ts";
import { getDb, inTransaction } from "@/db/client.ts";
import { expireReads, keepRead } from "@/db/read-cache.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseQuestId, QUEST_ID, type QuestId, type UserId } from "@/ids.ts";
import { LIFE_STARTING_LISTS, type StartingList } from "@/lists/list.ts";
import { seedLists } from "@/lists/list-store.ts";
import type { QuestSharing } from "@/quests/membership.ts";
import type { QuestName } from "@/quests/quest-name.ts";
import {
  SHARING_COLUMNS,
  type SharingRow,
  sharingOf,
} from "@/quests/quest-sharing.ts";
import { QUEST_STATUS, type QuestStatus } from "@/quests/quest-status.ts";
import {
  DEFAULT_QUEST_LISTS,
  QUEST_TEMPLATES,
  type QuestTemplateId,
} from "@/quests/quest-template.ts";

interface Quest {
  id: QuestId;
  name: string;
  createdAt: Date;
  status: QuestStatus;
  statusRevision: number;
  startingContext?: string | undefined;
  // Whether it is its owner's Life, which stays Active.
  life: boolean;
  // How it is shared, as the user reading it sees it.
  sharing: QuestSharing;
}

interface QuestRow {
  readonly id: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly status: string;
  readonly statusRevision: number;
  readonly startingContext: string | null;
  readonly life: boolean;
}

// The columns a quest is read from: only the fields this store uses.
const QUEST_COLUMNS: {
  readonly startingContext: typeof quests.startingContext;
  readonly status: typeof quests.status;
  readonly statusRevision: typeof quests.statusRevision;
  readonly id: typeof quests.id;
  readonly name: typeof quests.name;
  readonly createdAt: typeof quests.createdAt;
  readonly life: typeof quests.life;
} = {
  startingContext: quests.startingContext,
  status: quests.status,
  statusRevision: quests.statusRevision,
  id: quests.id,
  name: quests.name,
  createdAt: quests.createdAt,
  life: quests.life,
};

// Rows as quests, as viewer reads them. A row whose id is not a UUID is
// skipped, though the uuid column never holds one.
function toQuests(
  viewer: UserId,
  rows: readonly (QuestRow & SharingRow)[],
): Quest[] {
  return rows.flatMap((row) => {
    const questId = parseQuestId(row.id);
    if (questId === undefined) {
      return [];
    }
    return [
      {
        id: questId,
        name: row.name,
        startingContext: row.startingContext ?? undefined,
        createdAt: row.createdAt,
        status: QUEST_STATUS.parse(row.status),
        statusRevision: row.statusRevision,
        life: row.life,
        sharing: sharingOf(viewer, row),
      },
    ];
  });
}

// The quests open to the user, their own and those they are a member of,
// newest first.
async function listQuests(user: UserId): Promise<Quest[]> {
  "use cache";
  const found = await withAppErrors("listQuests", async () =>
    toQuests(
      user,
      await getDb()
        .select({ ...QUEST_COLUMNS, ...SHARING_COLUMNS })
        .from(quests)
        .where(questOpenTo(user))
        .orderBy(desc(quests.createdAt)),
    ),
  );
  keepRead(
    user,
    found.map(({ id }) => id),
  );
  return found;
}

// The quest with this id, or undefined if the id is malformed, unknown or
// not open to the user.
async function getQuest(user: UserId, id: string): Promise<Quest | undefined> {
  const questId = parseQuestId(id);
  if (questId === undefined) {
    return undefined;
  }
  return await readQuest(user, questId);
}

async function readQuest(
  user: UserId,
  questId: QuestId,
): Promise<Quest | undefined> {
  "use cache";
  keepRead(user, [questId]);
  const [quest] = await withAppErrors("getQuest", async () =>
    toQuests(
      user,
      await getDb()
        .select({ ...QUEST_COLUMNS, ...SHARING_COLUMNS })
        .from(quests)
        .where(and(eq(quests.id, questId), questOpenTo(user))),
    ),
  );
  return quest;
}

interface QuestStartOptions {
  readonly startingContext?: string;
}

// A new quest with its starting lists, under id when one is given. A
// quest that already has that id is left alone, and none is made.
async function insertQuest(
  owner: UserId,
  name: QuestName,
  starting: readonly StartingList[],
  options: QuestStartOptions & { readonly id?: QuestId },
): Promise<Quest | undefined> {
  const created = await withAppErrors("createQuest", () =>
    inTransaction(async (tx) => {
      const inserted = await tx
        .insert(quests)
        .values({ ...options, userId: owner, name })
        .onConflictDoNothing({ target: quests.id })
        .returning(QUEST_COLUMNS);
      // A new quest is its owner's own, with no members yet.
      const [quest] = toQuests(
        owner,
        inserted.map((row) => ({
          ...row,
          ownerId: owner,
          ownerName: null,
          hasMembers: false,
        })),
      );
      if (quest !== undefined) {
        await seedLists(tx, quest.id, starting);
      }
      return quest;
    }),
  );
  if (created !== undefined) {
    expireReads({ accounts: [owner] });
  }
  return created;
}

// A new quest with its starting lists.
async function createQuest(
  owner: UserId,
  name: QuestName,
  options: QuestStartOptions = {},
): Promise<Quest> {
  const quest = await insertQuest(owner, name, DEFAULT_QUEST_LISTS, options);
  if (quest === undefined) {
    throw new Error("Inserting a quest returned no quest");
  }
  return quest;
}

const ENCODER = new TextEncoder();
const HEXADECIMAL = 16;
const BYTE_HEX_DIGITS = 2;
const UUID_HASH =
  /^(?<first>[\da-f]{8})(?<second>[\da-f]{4}).(?<version>[\da-f]{3}).(?<variant>[\da-f]{3})(?<last>[\da-f]{12}).*$/u;

// Assign the same UUIDv8 to every retry of this owner's submission so
// the primary key prevents a retry from creating another quest.
async function submittedQuestId(
  owner: UserId,
  submissionId: string,
): Promise<QuestId> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    ENCODER.encode(`start-quest:${owner}:${submissionId.toLowerCase()}`),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(HEXADECIMAL).padStart(BYTE_HEX_DIGITS, "0"),
  ).join("");
  return QUEST_ID.parse(
    hex.replace(
      UUID_HASH,
      "$<first>-$<second>-8$<version>-8$<variant>-$<last>",
    ),
  );
}

// Starts a quest from a template, once per submission.
async function startQuest(
  owner: UserId,
  name: QuestName,
  {
    submissionId,
    templateId,
    ...options
  }: QuestStartOptions & {
    readonly submissionId: string;
    readonly templateId: QuestTemplateId;
  },
): Promise<Quest | undefined> {
  const template = QUEST_TEMPLATES.find((each) => each.id === templateId);
  if (template === undefined) {
    return undefined;
  }
  return insertQuest(owner, name, template.lists, {
    ...options,
    id: await submittedQuestId(owner, submissionId),
  });
}

// The name a new Life starts with.
const LIFE_NAME = "Life";

// Makes the owner's Life, with its starting lists, unless they have one.
// Two at once make one: the second insert finds the first's row.
async function ensureLife(owner: UserId): Promise<void> {
  const made = await withAppErrors("ensureLife", () =>
    inTransaction(async (tx) => {
      const [life] = await tx
        .insert(quests)
        .values({ userId: owner, name: LIFE_NAME, life: true })
        .onConflictDoNothing({
          target: quests.userId,
          where: sql`${quests.life}`,
        })
        .returning({ id: quests.id });
      const id = parseQuestId(life?.id ?? "");
      if (id !== undefined) {
        await seedLists(tx, id, LIFE_STARTING_LISTS);
      }
      return id !== undefined;
    }),
  );
  if (made) {
    expireReads({ accounts: [owner] });
  }
}

// The owner or a member can rename a quest. Unknown or inaccessible ids
// change nothing.
async function renameQuest(
  owner: UserId,
  id: QuestId,
  name: QuestName,
): Promise<boolean> {
  const changed = await withAppErrors("renameQuest", async () => {
    const renamed = await getDb()
      .update(quests)
      .set({ name })
      .where(and(eq(quests.id, id), questOpenTo(owner)))
      .returning({ id: quests.id });
    return renamed.length > 0;
  });
  if (changed) {
    expireReads({ accounts: [owner], quests: [id] });
  }
  return changed;
}

export type { Quest };
export {
  createQuest,
  ensureLife,
  getQuest,
  LIFE_NAME,
  listQuests,
  QUEST_COLUMNS,
  renameQuest,
  startQuest,
  toQuests,
};
