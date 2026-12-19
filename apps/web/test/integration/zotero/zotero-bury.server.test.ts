// Burying a Zotero Collection list's references against the test database
// and the run's fake Zotero (test/support/zotero/fake-zotero.ts): who in a
// quest may bury and unbury a reference, the place it comes back to, and
// what a sync leaves.
import { describe, expect, test } from "vitest";
import {
  readZoteroPassage,
  readZoteroReferences,
} from "@/server/reads/zotero/zotero-passage-reads.ts";
import {
  buryZoteroReference,
  moveZoteroReference,
} from "@/server/writes/zotero/zotero-passage-store.ts";
import { syncZoteroPassage } from "@/server/writes/zotero/zotero-sync.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type {
  ZoteroPassage,
  ZoteroReferenceSummary,
} from "@/shared/contracts/zotero/zotero-passage.ts";
import { plainText } from "@/shared/domain/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/shared/domain/zotero/zotero.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  zoteroNoteWrites,
  zoteroTagWrites,
} from "../../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  fakeZoteroOrigin,
  type ZoteroGrimoire,
  zoteroGrimoire,
  zoteroPassageOf,
} from "../../support/zotero/zotero-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { sharedZoteroGrimoire } from "./zotero-access-test-kit.ts";

// Austen, Brontë, Carroll and Dickens, in that Works Cited order.
const FOUR_BOOKS = [
  { bib: bookBib("Dickens, Charles", "Great Expectations") },
  { bib: bookBib("Carroll, Lewis", "Alice's Adventures in Wonderland") },
  { bib: bookBib("Austen, Jane", "Emma") },
  { bib: bookBib("Brontë, Charlotte", "Jane Eyre") },
];

function authorOf(entry: ZoteroPassage["references"][number]["entry"]): string {
  const text = plainText(entry);
  return text.slice(0, text.indexOf(","));
}

// Each reference's author, in the list's order, the open ones and the
// buried ones apart.
function sections(zotero: {
  readonly references: readonly ZoteroReferenceSummary[];
}): {
  readonly open: string[];
  readonly buried: string[];
} {
  return {
    open: zotero.references
      .filter(({ buried }) => !buried)
      .map(({ entry }) => authorOf(entry)),
    buried: zotero.references
      .filter(({ buried }) => buried)
      .map(({ entry }) => authorOf(entry)),
  };
}

function idOf(zotero: ZoteroPassage, author: string): ZoteroReferenceId {
  const reference = zotero.references.find(({ entry }) =>
    plainText(entry).startsWith(author),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author}`);
  }
  return reference.id;
}

function bury(
  user: User,
  quest: ZoteroGrimoire,
  referenceId: ZoteroReferenceId,
  buried: boolean,
): ReturnType<typeof buryZoteroReference> {
  return buryZoteroReference(
    user.id,
    { questId: quest.questId, listId: quest.listId, referenceId },
    buried,
  );
}

describe("use_case_bury_zotero_reference", () => {
  test("the owner and members share what is buried; no one else can bury", async () => {
    expect.hasAssertions();

    const { quest, member, outsiders } = await sharedZoteroGrimoire({
      items: FOUR_BOOKS,
    });
    const { owner } = quest;
    const imported = await zoteroPassageOf(owner, quest);
    const bronte = idOf(imported, "Brontë");
    const carroll = idOf(imported, "Carroll");
    function overview(): ReturnType<typeof readZoteroReferences> {
      return readZoteroReferences(member.id, quest.questId, quest.listId);
    }

    // The owner's burial, which the member sees.
    await expect(
      writeExpiresRead(overview, async () => {
        await expect(bury(owner, quest, bronte, true)).resolves.toBe("saved");
      }),
    ).resolves.toBe(true);
    expect(sections(await zoteroPassageOf(member, quest))).toStrictEqual({
      open: ["Austen", "Carroll", "Dickens"],
      buried: ["Brontë"],
    });
    expect(sections({ references: await overview() })).toStrictEqual(
      sections(await zoteroPassageOf(member, quest)),
    );
    await expect(bury(member, quest, bronte, true)).resolves.toBe("unchanged");

    // A member's unburial, which the owner sees.
    await expect(
      writeExpiresRead(
        () => zoteroPassageOf(owner, quest),
        async () => {
          await expect(bury(member, quest, bronte, false)).resolves.toBe(
            "saved",
          );
        },
      ),
    ).resolves.toBe(true);
    expect(sections(await zoteroPassageOf(owner, quest))).toStrictEqual({
      open: ["Austen", "Brontë", "Carroll", "Dickens"],
      buried: [],
    });

    await expect(
      Promise.all(
        outsiders.map(async (outsider) => ({
          list: await readZoteroPassage(
            outsider.id,
            quest.questId,
            quest.listId,
          ),
          references: await readZoteroReferences(
            outsider.id,
            quest.questId,
            quest.listId,
          ),
          bury: await bury(outsider, quest, carroll, true),
        })),
      ),
    ).resolves.toStrictEqual(
      outsiders.map(() => ({
        list: undefined,
        references: [],
        bury: "missing",
      })),
    );
    expect(sections(await zoteroPassageOf(owner, quest)).buried).toStrictEqual(
      [],
    );
  });

  test("a reference of another list is not found", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, { items: FOUR_BOOKS });
    const other = await zoteroGrimoire(owner, { items: FOUR_BOOKS });
    const theirs = await zoteroPassageOf(owner, other);

    await expect(
      bury(owner, quest, idOf(theirs, "Austen"), true),
    ).resolves.toBe("missing");
    expect(sections(await zoteroPassageOf(owner, other)).buried).toStrictEqual(
      [],
    );
  });

  test("an unburied reference comes back to its place among the others, as they were reordered", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, { items: FOUR_BOOKS });
    const imported = await zoteroPassageOf(owner, quest);
    const austen = idOf(imported, "Austen");
    const bronte = idOf(imported, "Brontë");
    await bury(owner, quest, bronte, true);
    const where = { questId: quest.questId, listId: quest.listId };

    await expect(
      moveZoteroReference(
        owner.id,
        { ...where, referenceId: austen },
        undefined,
      ),
    ).resolves.toBe("saved");

    await expect(bury(owner, quest, bronte, false)).resolves.toBe("saved");

    expect(sections(await zoteroPassageOf(owner, quest)).open).toStrictEqual([
      "Brontë",
      "Carroll",
      "Dickens",
      "Austen",
    ]);
  });
});

describe("use_case_sync_zotero_collection_passage: burials", () => {
  test("a sync keeps a reference buried and sends nothing for it", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, { items: FOUR_BOOKS });
    const imported = await zoteroPassageOf(owner, quest);
    await bury(owner, quest, idOf(imported, "Dickens"), true);

    await expect(
      syncZoteroPassage(owner.id, quest.questId, quest.listId),
    ).resolves.toBe("synced");

    expect(sections(await zoteroPassageOf(owner, quest))).toStrictEqual({
      open: ["Austen", "Brontë", "Carroll"],
      buried: ["Dickens"],
    });

    const { zoteroUserId } = quest.account;

    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), zoteroUserId),
    ).resolves.toStrictEqual([]);
    await expect(
      zoteroNoteWrites(fakeZoteroOrigin(), zoteroUserId),
    ).resolves.toStrictEqual([]);
  });
});
