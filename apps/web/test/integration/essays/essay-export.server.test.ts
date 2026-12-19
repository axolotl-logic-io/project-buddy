import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { essayCitations } from "@/server/infrastructure/db/tables/essays.ts";
import {
  readEssayExport,
  readEssayOutline,
  readParagraphEditor,
} from "@/server/reads/essays/essay-reads.ts";
import {
  changeOutline,
  saveParagraph,
} from "@/server/writes/essays/essay-store.ts";
import { citationMarker } from "@/shared/domain/essays/citation.ts";
import { entryFromBib } from "@/shared/domain/zotero/works-cited.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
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
      node: { kind: "section", name: "Floods" },
    });
    await changeOutline(owner.id, address, {
      kind: "add",
      node: { kind: "section", name: "Counterarguments" },
    });
    const { nodes } = await readEssayOutline(
      owner.id,
      quest.id,
      address.essayId,
    );
    const section = nodes.find(
      (node) => node.kind === "section" && node.name === "Floods",
    );
    requireTestCondition(section !== undefined, "Section not created");

    const { id, version } = savedParagraph(
      await saveParagraph(owner.id, address, {
        text: "The river rose.",
        inside: section.id,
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
        { id: section.id, kind: "section", depth: 1, text: "Floods" },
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
