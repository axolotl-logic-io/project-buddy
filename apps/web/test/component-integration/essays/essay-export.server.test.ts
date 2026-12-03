import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb } from "@/db/client.ts";
import { essayCitations } from "@/db/tables/essays.ts";
import { citationMarker } from "@/essays/citation.ts";
import {
  changeOutline,
  readEssayExport,
  readEssayOutline,
  readParagraphEditor,
  saveParagraph,
} from "@/essays/essay-store.ts";
import {
  exportBlocks,
  exportMarkdown,
  exportPlain,
} from "@/essays/export-formats.ts";
import { saveList } from "@/lists/list-store.ts";
import { entryFromBib } from "@/zotero/works-cited.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

describe("essay export", () => {
  test("use_case_export_essay", async () => {
    expect.hasAssertions();

    const [owner, member, stranger] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, member);
    const list = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Rivers Remembered",
    });
    requireTestCondition(
      list !== undefined && list !== "invalid-text",
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: list.id };
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "section", name: "Floods" },
    });
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "section", name: "Counterarguments" },
    });
    const { nodes } = await readEssayOutline(owner.id, quest.id, list.id);
    const section = nodes.find(
      (node) => node.kind === "section" && node.name === "Floods",
    );
    requireTestCondition(section !== undefined, "Section not created");

    const saved = await saveParagraph(owner.id, address, {
      text: "The river rose.",
    });
    requireTestCondition(
      saved.kind === "saved" && saved.current !== undefined,
      "Paragraph not created",
    );
    const { id, version } = saved.current;
    await changeOutline(owner.id, address, {
      kind: "move",
      id,
      to: { parentId: section.id },
    });

    const citation = crypto.randomUUID();
    await getDb()
      .insert(essayCitations)
      .values({
        id: citation,
        nodeId: id,
        defaultText: "Barry",
        ownText: "Barry 112",
        worksCited: entryFromBib("Barry, John M. <i>Rising Tide</i>, 1997."),
        workKey: "library:barry",
      });

    function read(): ReturnType<typeof readEssayExport> {
      return readEssayExport(member.id, address);
    }
    const text = `The river rose. ${citationMarker(citation)}`;

    await expect(
      writeExpiresRead(read, async () => {
        expect(
          (await saveParagraph(owner.id, address, { id, version, text })).kind,
        ).toBe("saved");
      }),
    ).resolves.toBe(true);

    const before = await readParagraphEditor(owner.id, address, { id });
    const exported = await read();
    requireTestCondition(
      exported !== undefined,
      "Essay export unavailable to a member",
    );

    expect(exported.omitted).toStrictEqual(["Counterarguments"]);
    expect(exportPlain(exportBlocks(exported, false))).toBe(
      "Rivers Remembered\n\nThe river rose (Barry 112).\n\nWorks Cited\n\nBarry, John M. Rising Tide, 1997.",
    );
    expect(exportMarkdown(exportBlocks(exported, true))).toBe(
      "# Rivers Remembered\n\n## Floods\n\nThe river rose (Barry 112).\n\n## Works Cited\n\nBarry, John M. *Rising Tide*, 1997.\n",
    );
    await expect(
      readEssayExport(stranger.id, address),
    ).resolves.toBeUndefined();
    await expect(
      readParagraphEditor(owner.id, address, { id }),
    ).resolves.toStrictEqual(before);
    await expect(
      getDb()
        .select()
        .from(essayCitations)
        .where(eq(essayCitations.id, citation)),
    ).resolves.toMatchObject([
      { referenceId: null, ownText: "Barry 112", defaultText: "Barry" },
    ]);
  });
});
