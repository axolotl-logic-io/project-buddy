import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb } from "@/db/client.ts";
import { essayCitations, essayWordChanges } from "@/db/tables/essays.ts";
import {
  changeOutline,
  readEssayOutline,
  readParagraphEditor,
  saveParagraph,
} from "@/essays/essay-store.ts";
import { type NodeId, outlineSummary } from "@/essays/outline.ts";
import { saveList } from "@/lists/list-store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const INITIAL_WORDS = 3;
const NEWER_WORDS = 4;
const FINAL_WORDS = 6;
const SPLIT_WORDS = 6;

describe("paragraph editor", () => {
  test("use_case_save_paragraph_conflict", async () => {
    expect.hasAssertions();

    const [owner, member, outsider] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, member);
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Floods and memory",
    });
    requireTestCondition(
      essay !== undefined && essay !== "invalid-text",
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };

    const created = await saveParagraph(owner.id, address, {
      text: "The river rose.",
    });
    requireTestCondition(
      created.kind === "saved" && created.current !== undefined,
      "Paragraph not created",
    );
    const { id, version } = created.current;
    function read(): ReturnType<typeof readParagraphEditor> {
      return readParagraphEditor(member.id, address, { id });
    }

    expect((await read())?.current).toMatchObject({
      version,
      text: "The river rose.",
    });
    await expect(
      readParagraphEditor(outsider.id, address, { id }),
    ).resolves.toBeUndefined();
    await expect(
      saveParagraph(outsider.id, address, {
        id,
        version,
        text: "A stranger's changes.",
      }),
    ).resolves.toStrictEqual({ kind: "unavailable" });

    const at = await testDatabaseTime();

    await expect(
      writeExpiresRead(read, async () => {
        const first = await saveParagraph(
          owner.id,
          address,
          { id, version, text: "The river rose overnight." },
          at,
        );

        expect(first.kind).toBe("saved");
      }),
    ).resolves.toBe(true);

    const second = await saveParagraph(member.id, address, {
      id,
      version,
      text: "The water came past the levees.",
    });
    requireTestCondition(
      second.kind === "conflict",
      "The stale save was accepted",
    );

    expect(second.savedBy).toBe(owner.name ?? owner.email);
    expect(second.savedAt).toStrictEqual(at);
    expect(second.latest?.text).toBe("The river rose overnight.");
    expect((await read())?.current).toStrictEqual(second.latest);

    const overwrite = await saveParagraph(member.id, address, {
      id,
      version: second.version,
      text: "The water came past the levees.",
    });

    expect(overwrite.kind).toBe("saved");
    expect((await read())?.current?.text).toBe(
      "The water came past the levees.",
    );

    const ledger = await getDb()
      .select()
      .from(essayWordChanges)
      .where(eq(essayWordChanges.essayId, essay.id))
      .orderBy(essayWordChanges.id);

    expect(
      ledger.map(({ wordsBefore, wordsAfter }) => [wordsBefore, wordsAfter]),
    ).toStrictEqual([
      [0, INITIAL_WORDS],
      [INITIAL_WORDS, NEWER_WORDS],
      [NEWER_WORDS, FINAL_WORDS],
    ]);
    expect(
      (await readEssayOutline(owner.id, quest.id, essay.id)).lastEdited,
    ).toBe(id);
    expect(
      (await readEssayOutline(member.id, quest.id, essay.id)).lastEdited,
    ).toBe(id);
  });

  test("splitting and joining move citation rows with their markers and keep the net word changes", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "River records",
    });
    requireTestCondition(
      essay !== undefined && essay !== "invalid-text",
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };
    const citation = crypto.randomUUID();
    const marker = `\uFFFC${citation}\uFFFC`;
    const created = await saveParagraph(owner.id, address, {
      text: `The rain stopped. Roads were flooded. ${marker}`,
    });
    requireTestCondition(
      created.kind === "saved" && created.current !== undefined,
      "Paragraph not created",
    );
    const { id, version } = created.current;
    await getDb()
      .insert(essayCitations)
      .values({
        id: citation,
        nodeId: id,
        worksCited: [{ text: "Floods", italic: true }],
        defaultText: "Lee",
        workKey: "library:lee",
      });

    const split = await saveParagraph(owner.id, address, {
      id,
      version,
      text: `The rain stopped.\n\nRoads were flooded. ${marker}`,
    });
    requireTestCondition(
      split.kind === "saved" && split.next !== undefined,
      "Paragraph did not split",
    );

    expect(split.current?.id).toBe(id);

    const lastEdited = await readEssayOutline(owner.id, quest.id, essay.id);

    expect(lastEdited.lastEdited).toBe(id);
    expect(outlineSummary(lastEdited.nodes).words).toBe(SPLIT_WORDS);

    const view = await readParagraphEditor(owner.id, address, {
      id: split.next,
    });

    expect(view?.current?.citations).toMatchObject([
      { id: citation, text: "Lee" },
    ]);
    expect(view?.current?.text).toBe(`Roads were flooded. ${marker}`);

    requireTestCondition(
      view?.current !== undefined,
      "Split paragraph could not be opened",
    );
    const stale = await saveParagraph(owner.id, address, {
      id,
      version,
      text: `The rain stopped. ${marker}`,
    });
    requireTestCondition(
      stale.kind === "conflict",
      "The split did not protect the stale draft",
    );
    const overwrite = await saveParagraph(owner.id, address, {
      id,
      version: stale.version,
      text: `The rain stopped. ${marker}`,
    });
    requireTestCondition(
      overwrite.kind === "saved" && overwrite.current !== undefined,
      "The stale draft could not be saved",
    );
    const copied = overwrite.current.citations.at(0);
    requireTestCondition(
      copied !== undefined,
      "The overwritten draft lost its citation",
    );

    expect(copied.text).toBe("Lee");
    expect(copied.id).not.toBe(citation);
    expect(
      (await readParagraphEditor(owner.id, address, { id: view.current.id }))
        ?.current?.citations,
    ).toMatchObject([{ id: citation, text: "Lee" }]);

    const joined = await saveParagraph(owner.id, address, {
      id: view.current.id,
      version: view.current.version,
      text: view.current.text,
      join: true,
    });

    expect(joined).toMatchObject({
      kind: "saved",
      current: {
        id,
        text: `The rain stopped. \uFFFC${copied.id}\uFFFC Roads were flooded. ${marker}`,
        citations: [copied, { id: citation, text: "Lee" }],
      },
    });
    await expect(
      readParagraphEditor(owner.id, address, { id: view.current.id }),
    ).resolves.toBeUndefined();

    const ledger = await getDb()
      .select()
      .from(essayWordChanges)
      .where(eq(essayWordChanges.essayId, essay.id));

    expect(
      ledger.reduce((sum, row) => sum + row.wordsAfter - row.wordsBefore, 0),
    ).toBe(SPLIT_WORDS);
  });

  test("splitting a paragraph keeps its parts in order, in its place", async () => {
    const owner = await testUser();
    const quest = await testData(owner).quest();
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Floods and memory",
    });
    requireTestCondition(
      essay !== undefined && essay !== "invalid-text",
      "Essay not created",
    );
    const essayId = essay.id;
    const address = { questId: quest.id, essayId };
    async function outline(): Promise<string[]> {
      const { nodes } = await readEssayOutline(owner.id, quest.id, essayId);
      return nodes.map((node) => {
        if (node.kind === "topic") {
          return `§ ${node.name}`;
        }
        return node.content;
      });
    }
    async function idOf(content: string): Promise<NodeId> {
      const { nodes } = await readEssayOutline(owner.id, quest.id, essayId);
      const node = nodes.find(
        (each) => each.kind === "paragraph" && each.content === content,
      );
      requireTestCondition(node !== undefined, `No paragraph ${content}`);
      return node.id;
    }
    const topic = await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "topic", name: "Floods" },
    });
    requireTestCondition(topic.kind === "saved", "Topic not added");
    const [floods] = (await readEssayOutline(owner.id, quest.id, essayId))
      .nodes;
    requireTestCondition(floods !== undefined, "Topic not found");
    await saveParagraph(owner.id, address, { text: "A.", inside: floods.id });
    await saveParagraph(owner.id, address, {
      text: "B.",
      after: await idOf("A."),
    });
    await saveParagraph(owner.id, address, {
      text: "C.",
      after: await idOf("B."),
    });

    await saveParagraph(owner.id, address, {
      id: await idOf("B."),
      version: 0,
      text: "B1.\n\nB2.\n\nB3.\n\nB4.",
    });

    await expect(outline()).resolves.toStrictEqual([
      "§ Floods",
      "A.",
      "B1.",
      "B2.",
      "B3.",
      "B4.",
      "C.",
    ]);

    await saveParagraph(owner.id, address, {
      text: "N1.\n\nN2.\n\nN3.",
      after: await idOf("A."),
    });
    await saveParagraph(owner.id, address, { text: "E1.\n\nE2.\n\nE3." });

    await expect(outline()).resolves.toStrictEqual([
      "§ Floods",
      "A.",
      "N1.",
      "N2.",
      "N3.",
      "B1.",
      "B2.",
      "B3.",
      "B4.",
      "C.",
      "E1.",
      "E2.",
      "E3.",
    ]);
  });
});
