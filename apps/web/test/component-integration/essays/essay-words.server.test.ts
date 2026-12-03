import { describe, expect, test } from "vitest";
import { saveTimeZone } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { essayCitations } from "@/db/tables/essays.ts";
import { citationMarker } from "@/essays/citation.ts";
import { changeOutline, saveParagraph } from "@/essays/essay-store.ts";
import { readEssayTools } from "@/essays/essay-word-store.ts";
import type { ParagraphResult, ParagraphView } from "@/essays/paragraph.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { saveList } from "@/lists/list-store.ts";
import { addDays, localDate, startOfDate } from "@/streaks/streaks.ts";
import { readTallyQuests } from "@/tallies/tally-store.ts";
import { addMember } from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testDatabaseTime } from "../../support/test-database/clock-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const FIRST_SAVE = 240;
const AFTER_CUT = 200;
const MEMBER_SAVE = 140;
const MEMBER_CUT = 40;
const CONCURRENT_SAVE = 65;
const SPLIT_PART = 100;
const FINAL_DAY_TOTAL = 230;
const TOTAL_EVENTS = 4;

function prose(count: number): string {
  return "river ".repeat(count).trim();
}

function paragraph(result: ParagraphResult): ParagraphView {
  requireTestCondition(
    result.kind === "saved" && result.current !== undefined,
    `Paragraph save returned ${result.kind}`,
  );
  return result.current;
}

describe("essay words", () => {
  test("use_case_essay_word_count", async () => {
    expect.hasAssertions();

    const [owner, member, outsider] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    const zone = "America/Los_Angeles";
    await saveTimeZone(owner.id, zone);
    const quest = await testData(owner).quest("Delta history");
    await addMember(owner, quest.id, member);
    const essay = await saveList(owner.id, quest.id, {
      type: "essay",
      name: "Rivers Remembered",
    });
    requireTestCondition(
      essay !== undefined && essay !== "invalid-text",
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };
    const today = localDate(await testDatabaseTime(), zone);
    const midnight = startOfDate(today, zone);
    const yesterday = new Date(midnight.getTime() - 1);

    await changeOutline(
      owner.id,
      address,
      { kind: "add", node: { kind: "section", name: "A hundred words" } },
      yesterday,
    );
    const first = paragraph(
      await saveParagraph(
        owner.id,
        address,
        { text: prose(FIRST_SAVE) },
        yesterday,
      ),
    );
    const citation = crypto.randomUUID();
    await getDb()
      .insert(essayCitations)
      .values({
        id: citation,
        nodeId: first.id,
        workKey: "library:barry",
        worksCited: [{ text: "Rising Tide", italic: true }],
        defaultText: "Barry",
      });
    const cut = paragraph(
      await saveParagraph(
        owner.id,
        address,
        {
          id: first.id,
          version: first.version,
          text: `${prose(AFTER_CUT)} ${citationMarker(citation)}`,
        },
        midnight,
      ),
    );

    expect(cut.citations).toMatchObject([{ id: citation, text: "Barry" }]);

    function readTools(): ReturnType<typeof readEssayTools> {
      return readEssayTools(member.id, address, midnight);
    }

    await expect(readTools()).resolves.toMatchObject({
      count: 200,
      today,
      wordsToExperience: 140,
    });
    expect((await readExperience(owner.id)).counts.writing).toBe(2);
    await expect(
      readEssayTools(outsider.id, address, midnight),
    ).resolves.toBeUndefined();

    await expect(
      writeExpiresRead(
        () => readExperience(member.id),
        async () => {
          const second = paragraph(
            await saveParagraph(
              member.id,
              address,
              { text: prose(MEMBER_SAVE) },
              midnight,
            ),
          );

          expect((await readExperience(member.id)).counts.writing).toBe(1);

          const shorter = paragraph(
            await saveParagraph(
              member.id,
              address,
              {
                id: second.id,
                version: second.version,
                text: prose(MEMBER_CUT),
              },
              midnight,
            ),
          );

          expect((await readTools())?.wordsToExperience).toBe(SPLIT_PART * 2);

          paragraph(
            await saveParagraph(
              member.id,
              address,
              {
                id: shorter.id,
                version: shorter.version,
                text: prose(MEMBER_SAVE),
              },
              midnight,
            ),
          );

          expect((await readExperience(member.id)).counts.writing).toBe(1);
        },
      ),
    ).resolves.toBe(true);

    function home(): ReturnType<typeof readTallyQuests> {
      return readTallyQuests(member.id, midnight);
    }

    await expect(
      writeExpiresRead(home, async () => {
        const results = await Promise.all([
          saveParagraph(
            owner.id,
            address,
            { text: prose(CONCURRENT_SAVE) },
            midnight,
          ),
          saveParagraph(
            member.id,
            address,
            { text: prose(CONCURRENT_SAVE) },
            midnight,
          ),
        ]);

        expect(results.map(({ kind }) => kind)).toStrictEqual([
          "saved",
          "saved",
        ]);
      }),
    ).resolves.toBe(true);

    // Splitting leaves a transient extra hundred in the ledger before the
    // original paragraph's row, but its saved word count stays at 470.
    await expect(
      writeExpiresRead(readTools, async () => {
        paragraph(
          await saveParagraph(
            owner.id,
            address,
            {
              id: cut.id,
              version: cut.version,
              text: `${prose(SPLIT_PART)}\n\n${prose(SPLIT_PART)}`,
            },
            midnight,
          ),
        );
      }),
    ).resolves.toBe(true);

    const writing = await Promise.all([
      readExperience(owner.id),
      readExperience(member.id),
    ]);

    expect(writing.reduce((sum, { counts }) => sum + counts.writing, 0)).toBe(
      TOTAL_EVENTS,
    );

    const tools = await readTools();

    expect(tools).toMatchObject({ count: 470, wordsToExperience: 70 });
    expect(tools?.days.map(({ total }) => total)).toStrictEqual([
      0,
      0,
      0,
      0,
      0,
      FIRST_SAVE,
      FINAL_DAY_TOTAL,
    ]);
    expect(tools?.days.at(-2)?.date).toBe(addDays(today, -1));
    await expect(home()).resolves.toStrictEqual([
      expect.objectContaining({
        quest: { id: quest.id, name: quest.name },
        essays: [
          expect.objectContaining({
            id: essay.id,
            count: 470,
            days: tools?.days,
          }),
        ],
      }),
    ]);
  });
});
