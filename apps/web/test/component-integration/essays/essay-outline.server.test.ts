import { describe, expect, test } from "vitest";
import { changeOutline, readEssayOutline } from "@/essays/essay-store.ts";
import { nodeLabel, outlineSummary } from "@/essays/outline.ts";
import { saveList } from "@/lists/list-store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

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
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "River towns",
    });
    requireTestCondition(
      essay !== undefined && essay !== "invalid-text",
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };
    function read(): ReturnType<typeof readEssayOutline> {
      return readEssayOutline(owner.id, quest.id, address.essayId);
    }

    await expect(
      saveList(writer.id, quest.id, { type: "plain", name: "Items" }, essay.id),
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
      (await readEssayOutline(outsider.id, quest.id, essay.id)).nodes,
    ).toHaveLength(0);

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
      (await readEssayOutline(writer.id, quest.id, essay.id)).lastEdited,
    ).toBe(paragraph.id);

    const removed = await changeOutline(owner.id, address, {
      kind: "remove",
      id: floods.id,
    });
    requireTestCondition(
      removed.kind === "saved" && removed.undo !== undefined,
      "Removing the section offered no Undo",
    );

    expect((await read()).nodes).toHaveLength(0);
    await expect(
      changeOutline(owner.id, address, { kind: "undo", ...removed.undo }),
    ).resolves.toStrictEqual({ kind: "saved" });

    const restored = await read();

    expect(restored.nodes.map(nodeLabel)).toStrictEqual([
      "Floods",
      "Records",
      "Water rose a foot.",
    ]);
    expect(outlineSummary(restored.nodes)).toStrictEqual({
      words: 4,
      paragraphs: 1,
      sections: ["Floods"],
    });
    await expect(
      changeOutline(owner.id, address, { kind: "undo", ...removed.undo }),
    ).resolves.toStrictEqual({ kind: "unavailable" });
  });
});
