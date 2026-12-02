import { expect } from "@playwright/test";
import { readExperience } from "@/experience/experience-store.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { newListKindName } from "../support/parts/new-list/names.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import { check, click, fill, open } from "../support/stable/playwright.ts";

const NEW_LIST: typeof QUEST_OVERVIEW_COPY.newList =
  QUEST_OVERVIEW_COPY.newList;
const TITLE = "Rivers Remembered";

test("use_case_create_essay", {
  tag: "@product-outcome",
}, async ({ account, otherAccount, page, testData }) => {
  const quest = await testData.quest("Delta history");
  await addMember(account, quest.id, otherAccount);
  const before = await readExperience(otherAccount.id);
  await logIn(page, otherAccount);
  await open(page, `/quests/${quest.id}`);
  await click(
    page.getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList)),
  );
  const kinds = page.getByRole(...named("dialog", NEW_LIST.title));
  await check(kinds.getByRole(...named("radio", newListKindName("essay"))));
  await click(kinds.getByRole(...named("button", NEW_LIST.next)));
  const details = page.getByRole(...named("dialog", NEW_LIST.titleOf("essay")));
  await fill(details.getByRole(...named("textbox", ESSAY_COPY.title)), TITLE);
  await click(details.getByRole(...named("button", NEW_LIST.create)));
  await expect(page.getByRole(...named("heading", TITLE))).toBeVisible();
  await expect(page.getByText(ESSAY_COPY.empty)).toBeVisible();
  const after = await readExperience(otherAccount.id);
  expect(after.experience).toBe(before.experience + 1);

  await click(page.getByRole(...named("button", ESSAY_COPY.section)));
  await fill(
    page.getByRole(...named("textbox", ESSAY_COPY.sectionName)),
    "Introduction",
  );
  await click(page.getByRole(...named("button", ESSAY_COPY.save)));
  await expect(
    page.getByRole(...named("button", "Introduction")),
  ).toBeVisible();
  await click(page.getByRole(...named("link", ESSAY_COPY.back(quest.name))));
  const card = page.getByRole(...named("region", TITLE));
  await expect(card).toContainText("0 words");
  await expect(card).toContainText("Introduction");
  await expect(page.getByRole(...named("radio", TITLE))).toHaveCount(0);
  await click(card.getByRole("link"));

  await click(page.getByRole(...named("button", LISTS_COPY.settings)));
  await expect(
    page.getByRole(...named("combobox", LISTS_COPY.fields.type)),
  ).toHaveCount(0);
  await fill(
    page.getByRole(...named("textbox", ESSAY_COPY.title)),
    "Rivers Revisited",
  );
  await click(page.getByRole(...named("button", LISTS_COPY.save)));
  await expect(
    page.getByRole(...named("heading", "Rivers Revisited")),
  ).toBeVisible();
  await click(page.getByRole(...named("button", ESSAY_COPY.removeEssay)));
  const confirm = page.getByRole(
    ...named("alertdialog", ESSAY_COPY.removeEssay),
  );
  await click(confirm.getByRole(...named("button", ESSAY_COPY.removeEssay)));
  await expect(
    page.getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label)),
  ).toBeVisible();
  await expect(
    page.getByRole(...named("region", "Rivers Revisited")),
  ).toHaveCount(0);
});
