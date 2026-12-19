// Quests, stored in Postgres. A quest is open to its owner and its
// accepted members (src/server/infrastructure/db/owner-scope.ts): every function takes the
// acting user first and reads only quests open to them. An id from outside the code, such as a
// route parameter, is looked up as a string; anything malformed, unknown or
// another user's is not found.

import { and, desc, eq, sql } from "drizzle-orm";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import { getDb, inTransaction } from "@/server/infrastructure/db/client.ts";
import { grimoireOpenTo } from "@/server/infrastructure/db/owner-scope.ts";
import {
  expireReads,
  keepRead,
} from "@/server/infrastructure/db/read-cache.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import {
  GRIMOIRE_COLUMNS,
  toGrimoires,
} from "@/server/reads/grimoires/grimoire-reads.ts";
import { SHARING_COLUMNS } from "@/server/reads/grimoires/grimoire-sharing.ts";
import { seedPassages } from "@/server/writes/passages/passage-store.ts";
import type { Grimoire } from "@/shared/contracts/grimoires/grimoire.ts";
import type { GrimoireName } from "@/shared/domain/grimoires/grimoire-name.ts";
import type { GrimoireStatus } from "@/shared/domain/grimoires/grimoire-status.ts";
import {
  GRIMOIRE_ID,
  type GrimoireId,
  parseGrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import {
  LIFE_STARTING_PASSAGES,
  type StartingPassage,
} from "@/shared/domain/passages/passage.ts";
import {
  DEFAULT_GRIMOIRE_PASSAGES,
  GRIMOIRE_TEMPLATES,
  type GrimoireTemplateId,
} from "@/shared/presentation/grimoires/grimoire-template.ts";

// The quests open to the user, their own and those they are a member of,
// newest first.
async function listGrimoires(user: UserId): Promise<Grimoire[]> {
  "use cache";
  const found = await withAppErrors("listQuests", async () =>
    toGrimoires(
      user,
      await getDb()
        .select({ ...GRIMOIRE_COLUMNS, ...SHARING_COLUMNS })
        .from(quests)
        .where(grimoireOpenTo(user))
        .orderBy(desc(quests.createdAt)),
    ),
  );
  keepRead(
    user,
    found.map(({ id }) => id),
  );
  return found;
}

interface GrimoireStartOptions {
  readonly startingContext?: string;
}

// A new quest with its starting lists, under id when one is given. A
// quest that already has that id is left alone, and none is made.
async function insertGrimoire(
  owner: UserId,
  name: GrimoireName,
  starting: readonly StartingPassage[],
  options: GrimoireStartOptions & { readonly id?: GrimoireId },
): Promise<Grimoire | undefined> {
  const created = await withAppErrors("createQuest", () =>
    inTransaction(async (tx) => {
      const inserted = await tx
        .insert(quests)
        .values({ ...options, userId: owner, name })
        .onConflictDoNothing({ target: quests.id })
        .returning(GRIMOIRE_COLUMNS);
      // A new quest is its owner's own, with no members yet.
      const [quest] = toGrimoires(
        owner,
        inserted.map((row) => ({
          ...row,
          ownerId: owner,
          ownerName: null,
          hasMembers: false,
        })),
      );
      if (quest !== undefined) {
        await seedPassages(tx, quest.id, starting);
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
async function createGrimoire(
  owner: UserId,
  name: GrimoireName,
  options: GrimoireStartOptions = {},
): Promise<Grimoire> {
  const quest = await insertGrimoire(
    owner,
    name,
    DEFAULT_GRIMOIRE_PASSAGES,
    options,
  );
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
async function submittedGrimoireId(
  owner: UserId,
  submissionId: string,
): Promise<GrimoireId> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    ENCODER.encode(`start-quest:${owner}:${submissionId.toLowerCase()}`),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(HEXADECIMAL).padStart(BYTE_HEX_DIGITS, "0"),
  ).join("");
  return GRIMOIRE_ID.parse(
    hex.replace(
      UUID_HASH,
      "$<first>-$<second>-8$<version>-8$<variant>-$<last>",
    ),
  );
}

// Starts a quest from a template, once per submission.
async function startGrimoire(
  owner: UserId,
  name: GrimoireName,
  {
    submissionId,
    templateId,
    ...options
  }: GrimoireStartOptions & {
    readonly submissionId: string;
    readonly templateId: GrimoireTemplateId;
  },
): Promise<Grimoire | undefined> {
  const template = GRIMOIRE_TEMPLATES.find((each) => each.id === templateId);
  if (template === undefined) {
    return undefined;
  }
  return insertGrimoire(owner, name, template.passages, {
    ...options,
    id: await submittedGrimoireId(owner, submissionId),
  });
}

// The name a new Life starts with.
const LIFE_NAME = "Life";

// Makes the owner's Life with its starting lists unless they have one.
// Inserting Life also creates its personal pin in this transaction.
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
      const id = parseGrimoireId(life?.id ?? "");
      if (id !== undefined) {
        await seedPassages(tx, id, LIFE_STARTING_PASSAGES);
      }
      return id;
    }),
  );
  if (made !== undefined) {
    expireReads({ accounts: [owner], quests: [made] });
  }
}

// The owner or a member can rename a quest. Unknown or inaccessible ids
// change nothing.
async function renameGrimoire(
  owner: UserId,
  id: GrimoireId,
  name: GrimoireName,
): Promise<boolean> {
  const changed = await withAppErrors("renameQuest", async () => {
    const renamed = await getDb()
      .update(quests)
      .set({ name })
      .where(and(eq(quests.id, id), grimoireOpenTo(owner)))
      .returning({ id: quests.id });
    return renamed.length > 0;
  });
  if (changed) {
    expireReads({ accounts: [owner], quests: [id] });
  }
  return changed;
}

// Deletes or restores an open quest, keeping its contents and membership.
async function changeGrimoireStatus(
  user: UserId,
  id: GrimoireId,
  status: GrimoireStatus,
): Promise<boolean> {
  const changed = await withAppErrors("change quest status", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return false;
      }
      const available = and(
        eq(quests.id, id),
        eq(quests.life, false),
        grimoireOpenTo(user),
      );
      const [quest] = await tx
        .select({ id: quests.id })
        .from(quests)
        .where(available)
        .for("no key update");
      if (quest === undefined) {
        return false;
      }
      // Recheck membership after obtaining the lock used by member removal.
      const updated = await tx
        .update(quests)
        .set({ status })
        .where(available)
        .returning({ id: quests.id });
      return updated.length > 0;
    }),
  );
  if (changed) {
    expireReads({ accounts: [user], quests: [id] });
  }
  return changed;
}

export {
  changeGrimoireStatus,
  createGrimoire,
  ensureLife,
  LIFE_NAME,
  listGrimoires,
  renameGrimoire,
  startGrimoire,
};
