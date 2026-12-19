import { describe, expect, test } from "vitest";
import { savePassageAction } from "@/actions/passages/passage-actions.ts";
import { readEssayOutline } from "@/server/reads/essays/essay-reads.ts";
import { readEssayTools } from "@/server/reads/essays/essay-word-reads.ts";
import { MAX_ESSAY_WORD_GOAL } from "@/shared/domain/essays/essay-goal.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { addMember } from "../../support/grimoires/grimoire-members-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { formOf } from "../test-database/form-test-kit.ts";
import {
  tagsExpiredBy,
  tagsKeptBy,
} from "../test-database/read-cache-test-kit.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import { testEssay } from "./essay-test-kit.ts";

describe("essay word goal", () => {
  test("members share the saved goal, and clearing it reaches both views", async () => {
    expect.hasAssertions();

    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const { id: questId } = await testData(owner).quest("Transportation");
    await addMember(owner, questId, member);
    const address = await testEssay(owner.id, questId, "Night trains");
    const fields = {
      questId,
      listId: address.essayId,
      type: "essay",
      name: "Night trains",
    };
    const outlineTags = await tagsKeptBy(() =>
      readEssayOutline(owner.id, questId, address.essayId),
    );
    const toolsTags = await tagsKeptBy(() => readEssayTools(owner.id, address));

    await expect(readEssayTools(owner.id, address)).resolves.toMatchObject({
      wordGoal: null,
      paragraphCount: 0,
    });

    await signIn(member);
    const expired = await tagsExpiredBy(async () => {
      await expect(
        savePassageAction({}, formOf({ ...fields, wordGoal: "2e3" })),
      ).resolves.toStrictEqual({ saved: true });
    });

    expect([...outlineTags].some((tag) => expired.has(tag))).toBe(true);
    expect([...toolsTags].some((tag) => expired.has(tag))).toBe(true);
    await expect(
      readEssayOutline(owner.id, questId, address.essayId),
    ).resolves.toMatchObject({ wordGoal: 2000 });
    await expect(readEssayTools(owner.id, address)).resolves.toMatchObject({
      wordGoal: 2000,
    });

    await signIn(owner);
    const renamed = { ...fields, name: "Night trains in Europe" };

    await expect(savePassageAction({}, formOf(renamed))).resolves.toStrictEqual(
      { saved: true },
    );
    await expect(readEssayTools(member.id, address)).resolves.toMatchObject({
      title: renamed.name,
      wordGoal: 2000,
    });
    await expect(
      savePassageAction({}, formOf({ ...renamed, wordGoal: "" })),
    ).resolves.toStrictEqual({ saved: true });
    await expect(
      readEssayOutline(member.id, questId, address.essayId),
    ).resolves.toMatchObject({ wordGoal: null });
    await expect(readEssayTools(member.id, address)).resolves.toMatchObject({
      wordGoal: null,
    });
  });

  test("invalid goals and saves by outsiders leave the settings intact", async () => {
    expect.hasAssertions();

    const [owner, outsider] = await Promise.all([testUser(), testUser()]);
    const { id: questId } = await testData(owner).quest("Design");
    const address = await testEssay(owner.id, questId, "A chair");
    const fields = {
      questId,
      listId: address.essayId,
      type: "essay",
      name: "Chairs",
    };
    await signIn(owner);
    await Promise.all(
      ["0", "1.5", String(MAX_ESSAY_WORD_GOAL + 1)].map(
        async (wordGoal): Promise<void> => {
          await expect(
            savePassageAction({}, formOf({ ...fields, wordGoal })),
          ).resolves.toMatchObject({ error: ESSAY_COPY.invalidWordGoal });
        },
      ),
    );
    await signIn(outsider);

    await expect(
      savePassageAction({}, formOf({ ...fields, wordGoal: "1500" })),
    ).resolves.toMatchObject({ error: PASSAGES_COPY.unavailable });
    await expect(readEssayTools(owner.id, address)).resolves.toMatchObject({
      title: "A chair",
      wordGoal: null,
    });
  });
});
