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
import { entryFromBib } from "@/zotero/works-cited.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { savedParagraph, testEssay } from "./essay-test-kit.ts";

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
    const address = await testEssay(owner.id, quest.id, "Rivers Remembered");
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "topic", name: "Floods" },
    });
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "topic", name: "Counterarguments" },
    });
    const { nodes } = await readEssayOutline(
      owner.id,
      quest.id,
      address.essayId,
    );
    const topic = nodes.find(
      (node) => node.kind === "topic" && node.name === "Floods",
    );
    requireTestCondition(topic !== undefined, "Topic not created");

    const { id, version } = savedParagraph(
      await saveParagraph(owner.id, address, {
        text: "The river rose.",
        inside: topic.id,
      }),
    );

    const citation = crypto.randomUUID();
    const worksCited = entryFromBib("Barry, John M. <i>Rising Tide</i>, 1997.");
    await getDb().insert(essayCitations).values({
      id: citation,
      nodeId: id,
      defaultText: "Barry",
      ownText: "Barry 112",
      worksCited,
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

    await expect(read()).resolves.toStrictEqual({
      title: "Rivers Remembered",
      omitted: ["Counterarguments"],
      body: [
        { id: topic.id, kind: "topic", depth: 1, text: "Floods" },
        { id, kind: "paragraph", text: "The river rose (Barry 112)." },
      ],
      worksCited: [{ key: "library:barry", entry: worksCited }],
    });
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
