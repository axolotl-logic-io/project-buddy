import { describe, expect, test } from "vitest";
import {
  readEssayOutline,
  readEssaySummary,
  readParagraphEditor,
} from "@/server/reads/essays/essay-reads.ts";
import { readEssayTools } from "@/server/reads/essays/essay-word-reads.ts";
import {
  changeOutline,
  saveParagraph,
} from "@/server/writes/essays/essay-store.ts";
import { savePassage } from "@/server/writes/passages/passage-store.ts";
import { nodeLabel, outlineSummary } from "@/shared/domain/essays/outline.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { testEssay } from "./essay-test-kit.ts";

describe("essay outline", () => {
  test("members share nested moves and undo while retaining their own last edited paragraph", async () => {
    expect.hasAssertions();

    const [owner, writer, outsider] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, writer);
    const address = await testEssay(owner.id, quest.id, "River towns");
    function read(): ReturnType<typeof readEssayOutline> {
      return readEssayOutline(owner.id, quest.id, address.essayId);
    }
    function summary(): ReturnType<typeof readEssaySummary> {
      return readEssaySummary(owner.id, quest.id, address.essayId);
    }

    await expect(
      savePassage(
        writer.id,
        quest.id,
        { type: "plain", name: "Items" },
        { listId: address.essayId },
      ),
    ).resolves.toBeUndefined();

    await Promise.all([
      changeOutline(writer.id, address, {
        kind: "add",
        node: { kind: "section", name: "Records" },
      }),
      changeOutline(writer.id, address, {
        kind: "add",
        node: { kind: "section", name: "Floods" },
      }),
      changeOutline(writer.id, address, {
        kind: "add",
        node: { kind: "paragraph", content: "Water rose a foot." },
      }),
    ]);
    const { nodes } = await read();
    const records = nodes.find((node) => nodeLabel(node) === "Records");
    const floods = nodes.find((node) => nodeLabel(node) === "Floods");
    const paragraph = nodes.find((node) => node.kind === "paragraph");
    requireTestCondition(
      records !== undefined && floods !== undefined && paragraph !== undefined,
      "The outline lost a concurrent addition",
    );

    await expect(
      changeOutline(outsider.id, address, {
        kind: "remove",
        id: records.id,
      }),
    ).resolves.toStrictEqual({ kind: "unavailable" });
    expect(
      (await readEssayOutline(outsider.id, quest.id, address.essayId)).nodes,
    ).toHaveLength(0);
    await expect(
      readEssaySummary(outsider.id, quest.id, address.essayId),
    ).resolves.toStrictEqual(outlineSummary([]));

    await expect(
      writeExpiresRead(read, async () => {
        await expect(
          changeOutline(writer.id, address, {
            kind: "move",
            id: records.id,
            to: { parentId: floods.id },
          }),
        ).resolves.toStrictEqual({ kind: "saved" });
      }),
    ).resolves.toBe(true);
    await expect(
      changeOutline(writer.id, address, {
        kind: "move",
        id: paragraph.id,
        to: { parentId: records.id },
      }),
    ).resolves.toStrictEqual({ kind: "saved" });
    await expect(
      changeOutline(writer.id, address, {
        kind: "move",
        id: floods.id,
        to: { parentId: records.id },
      }),
    ).resolves.toStrictEqual({ kind: "cycle" });
    expect((await read()).nodes.map(nodeLabel)).toStrictEqual([
      "Floods",
      "Records",
      "Water rose a foot.",
    ]);
    expect((await read()).lastEdited).toBeUndefined();
    expect(
      (await readEssayOutline(writer.id, quest.id, address.essayId)).lastEdited,
    ).toBe(paragraph.id);

    const removed = await changeOutline(owner.id, address, {
      kind: "remove",
      id: floods.id,
    });
    requireTestCondition(
      removed.kind === "saved",
      "The section was not removed",
    );
    const { undo } = removed;
    requireTestCondition(
      undo !== undefined,
      "Removing the section offered no Undo",
    );

    expect((await read()).nodes).toHaveLength(0);
    await expect(summary()).resolves.toStrictEqual(outlineSummary([]));
    await expect(readEssayTools(writer.id, address)).resolves.toMatchObject({
      paragraphCount: 0,
    });
    await expect(
      writeExpiresRead(summary, async () => {
        await expect(
          changeOutline(owner.id, address, { kind: "undo", ...undo }),
        ).resolves.toStrictEqual({ kind: "saved" });
      }),
    ).resolves.toBe(true);

    const restored = await read();

    expect(restored.nodes.map(nodeLabel)).toStrictEqual([
      "Floods",
      "Records",
      "Water rose a foot.",
    ]);
    await expect(summary()).resolves.toStrictEqual({
      words: 4,
      paragraphs: 1,
      sections: ["Floods"],
    });
    await expect(readEssayTools(writer.id, address)).resolves.toMatchObject({
      paragraphCount: 1,
    });
    await expect(
      changeOutline(owner.id, address, { kind: "undo", ...undo }),
    ).resolves.toStrictEqual({ kind: "unavailable" });
  });

  test("a section's menu adds paragraphs and sections at the end of that section", async () => {
    expect.hasAssertions();

    const owner = await testUser();
    const quest = await testData(owner).quest();
    const address = await testEssay(owner.id, quest.id, "River towns");
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "section", name: "Records" },
    });
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "section", name: "Floods" },
    });
    const sections = (
      await readEssayOutline(owner.id, quest.id, address.essayId)
    ).nodes;
    const records = sections.find((node) => nodeLabel(node) === "Records");
    requireTestCondition(records !== undefined, "Section not created");
    await saveParagraph(owner.id, address, {
      text: "Ledgers survived.",
      inside: records.id,
    });

    await expect(
      readParagraphEditor(owner.id, address, { inside: records.id }),
    ).resolves.toMatchObject({ section: "Records", index: 1 });

    await changeOutline(owner.id, address, {
      kind: "add",
      inside: records.id,
      node: { kind: "section", name: "Ledgers" },
    });
    await saveParagraph(owner.id, address, {
      text: "Maps followed.",
      inside: records.id,
    });

    const { nodes } = await readEssayOutline(
      owner.id,
      quest.id,
      address.essayId,
    );

    expect(
      nodes.map((node) => [nodeLabel(node), node.parentId === records.id]),
    ).toStrictEqual([
      ["Records", false],
      ["Ledgers survived.", true],
      ["Ledgers", true],
      ["Maps followed.", true],
      ["Floods", false],
    ]);

    const paragraph = nodes.find((node) => node.kind === "paragraph");
    requireTestCondition(paragraph !== undefined, "Paragraph not created");

    await expect(
      changeOutline(owner.id, address, {
        kind: "add",
        inside: paragraph.id,
        node: { kind: "section", name: "Notes" },
      }),
    ).resolves.toStrictEqual({ kind: "destination" });
  });
});
