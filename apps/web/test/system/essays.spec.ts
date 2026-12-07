import { expect } from "@playwright/test";
import { changeOutline, readEssayOutline } from "@/essays/essay-store.ts";
import { essayPath } from "@/essays/paragraph.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { saveList } from "@/lists/list-store.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { newListKindName } from "../support/parts/new-list/names.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { containing, named } from "../support/stable/named.ts";
import {
  check,
  click,
  drag,
  fill,
  fillEditable,
  open,
  revisit,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

const NEW_LIST: typeof QUEST_OVERVIEW_COPY.newList =
  QUEST_OVERVIEW_COPY.newList;
const TITLE = "Rivers Remembered";

test.describe("essays", () => {
  test("use_case_create_essay", async ({
    account,
    otherAccount,
    page,
    testData,
  }) => {
    const quest = await testData.quest("Delta history");
    await addMember(account, quest.id, otherAccount);
    const before = await readExperience(otherAccount.id);
    await logIn(page, otherAccount);
    await open(page, `/quests/${quest.id}`);
    await click(
      page
        .getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label))
        .getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList)),
    );
    const kinds = page.getByRole(...named("dialog", NEW_LIST.title));
    await check(kinds.getByRole(...named("radio", newListKindName("essay"))));
    await click(kinds.getByRole(...named("button", NEW_LIST.next)));
    const details = page.getByRole(
      ...named("dialog", NEW_LIST.titleOf("essay")),
    );
    await fill(details.getByRole(...named("textbox", ESSAY_COPY.title)), TITLE);
    await click(details.getByRole(...named("button", NEW_LIST.create)));
    await expect(
      page.getByRole(...named("heading", TITLE, { level: 1 })),
    ).toBeVisible();
    await expect(page.getByText(ESSAY_COPY.empty)).toBeVisible();
    const after = await readExperience(otherAccount.id);
    expect(after.experience).toBe(before.experience + 1);

    await click(page.getByRole(...named("button", ESSAY_COPY.topic)));
    await fill(
      page.getByRole(...named("textbox", ESSAY_COPY.topicName)),
      "Introduction",
    );
    await click(page.getByRole(...named("button", ESSAY_COPY.save)));
    await expect(
      page.getByRole(...named("button", "Introduction")),
    ).toBeVisible();
    await click(page.getByRole(...named("link", ESSAY_COPY.back(quest.name))));
    // A new essay starts unpinned, in All lists; pinned, it shows in full.
    await click(
      page.getByRole(...named("button", QUEST_OVERVIEW_COPY.pin(TITLE))),
    );
    const card = page.getByRole(...named("region", TITLE));
    await expect(card).toContainText("0 words");
    await expect(card).toContainText("Introduction");
    await expect(page.getByRole(...named("radio", TITLE))).toHaveCount(0);
    await click(card.getByRole("link"));

    const settings = page.getByRole(...named("button", LISTS_COPY.settings));
    const dialog = page.getByRole(...named("dialog", LISTS_COPY.settings));
    await click(settings);
    await expect(dialog).toBeVisible();
    await expect(
      page.getByRole(...named("combobox", LISTS_COPY.fields.type)),
    ).toHaveCount(0);
    await fill(
      page.getByRole(...named("textbox", ESSAY_COPY.title)),
      "Rivers Revisited",
    );
    await click(page.getByRole(...named("button", LISTS_COPY.save)));
    await expect(
      page.getByRole(...named("heading", "Rivers Revisited", { level: 1 })),
    ).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(settings).toBeFocused();
    await click(settings);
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

  test.describe("use_case_outline_essay", () => {
    test("returning from Home clears a refused outline move", {
      tag: ["@navigation-context", "@webkit"],
    }, async ({ account, page, testData }) => {
      const quest = await testData.quest("Delta history");
      const essay = await saveList(account.id, quest.id, {
        type: "essay",
        name: TITLE,
      });
      requireTestCondition(
        typeof essay === "object" && "id" in essay,
        "Essay not created",
      );
      const address = { questId: quest.id, essayId: essay.id };
      const parent = "Conclusion";
      const child = "Final thought";
      await changeOutline(account.id, address, {
        kind: "add",
        node: { kind: "topic", name: parent },
      });
      const [topic] = (await readEssayOutline(account.id, quest.id, essay.id))
        .nodes;
      requireTestCondition(topic !== undefined, "Topic not created");
      await changeOutline(account.id, address, {
        kind: "add",
        inside: topic.id,
        node: { kind: "topic", name: child },
      });

      await logIn(page, account);
      await open(page, essayPath(address));
      await drag(
        page.getByRole(...named("button", REORDER_COPY.reorder(parent))),
        page.getByRole(...named("button", child)),
        {},
      );
      const refusal = page
        .getByRole("alert")
        .filter({ hasText: ESSAY_COPY.cycle });

      await expect(refusal).toBeVisible();

      const trail = page.getByRole(
        ...named("navigation", SITE_COPY.breadcrumbs),
      );
      await click(trail.getByRole(...named("link", HOME_COPY.heading)));

      await expect(
        page.getByRole(...named("heading", HOME_COPY.heading)),
      ).toBeVisible();

      await revisit(page, "back");

      await expect(
        page.getByRole(...named("heading", TITLE, { level: 1 })),
      ).toBeVisible();
      await expect(refusal).toHaveCount(0);
    });
  });

  test("use_case_write_paragraph", {
    tag: "@webkit",
  }, async ({ account, page, testData }) => {
    const quest = await testData.quest("Delta history");
    const essay = await saveList(account.id, quest.id, {
      type: "essay",
      name: TITLE,
    });
    requireTestCondition(
      typeof essay === "object" && "id" in essay,
      "Essay not created",
    );
    const address = { questId: quest.id, essayId: essay.id };
    const writtenSummary = "15 words · 3 paragraphs";
    await changeOutline(account.id, address, {
      kind: "add",
      node: { kind: "topic", name: "Downstream" },
    });
    const [topic] = (await readEssayOutline(account.id, quest.id, essay.id))
      .nodes;
    requireTestCondition(topic !== undefined, "Topic not created");
    await changeOutline(account.id, address, {
      kind: "add",
      node: { kind: "paragraph", content: "The levees held." },
    });
    const downstream = (await readEssayOutline(account.id, quest.id, essay.id))
      .lastEdited;
    requireTestCondition(downstream !== undefined, "Paragraph not created");
    await changeOutline(account.id, address, {
      kind: "move",
      id: downstream,
      to: { parentId: topic.id },
    });

    await changeOutline(account.id, address, {
      kind: "add",
      node: { kind: "topic", name: "Upstream" },
    });
    const upstream = (
      await readEssayOutline(account.id, quest.id, essay.id)
    ).nodes.find((node) => node.kind === "topic" && node.name === "Upstream");
    requireTestCondition(upstream !== undefined, "Topic not created");
    await changeOutline(account.id, address, {
      kind: "move",
      id: upstream.id,
      to: { parentId: null, before: topic.id },
    });
    await changeOutline(account.id, address, {
      kind: "add",
      node: { kind: "paragraph", content: "Upstream, the rain fell." },
    });
    const first = (await readEssayOutline(account.id, quest.id, essay.id))
      .lastEdited;
    requireTestCondition(first !== undefined, "Paragraph not created");
    await changeOutline(account.id, address, {
      kind: "move",
      id: first,
      to: { parentId: upstream.id },
    });

    await logIn(page, account);
    await open(page, essayPath(address));
    await click(page.getByRole(...named("link", "The levees held.")));
    await click(
      page.getByRole(...named("link", ESSAY_COPY.backToEssay(TITLE))),
    );
    await click(
      page.getByRole(
        ...named("button", ESSAY_COPY.actions("The levees held.")),
      ),
    );
    await click(page.getByRole(...named("menuitem", ESSAY_COPY.insertAfter)));

    const field = page.getByRole(...named("textbox", ESSAY_COPY.paragraphText));
    const save = page.getByRole(...named("button", ESSAY_COPY.save));
    const previous = page.getByRole(...named("button", ESSAY_COPY.previous));
    const next = page.getByRole(...named("button", ESSAY_COPY.next));
    const outline = page.getByRole(
      ...named("link", ESSAY_COPY.backToEssay(TITLE)),
    );
    const join = page.getByRole(...named("button", ESSAY_COPY.join));
    await expect(
      page.getByRole(...named("heading", "Downstream")),
    ).toBeVisible();
    await fillEditable(field, "Flood marks remained.\n\nThe river turned.");
    await click(save);
    await expect(field).toHaveText("Flood marks remained.");
    await expect(page.getByText("¶ 3 / 4")).toBeVisible();
    await click(next);
    await expect(field).toHaveText("The river turned.");
    await expect(next).toBeDisabled();

    await fillEditable(field, "The river turned west.");
    await click(join);
    await expect(field).toHaveText(
      "Flood marks remained. The river turned west.",
    );
    await expect(join).toHaveCount(1);
    await click(previous);
    await expect(field).toHaveText("The levees held.");
    await expect(join).toHaveCount(0);
    await click(previous);
    await expect(field).toHaveText("Upstream, the rain fell.");
    await expect(previous).toBeDisabled();
    await click(next);
    await expect(field).toHaveText("The levees held.");
    await fillEditable(field, "The old levees held.");
    await click(page.getByRole(...named("button", ESSAY_COPY.context)));
    const context = page.getByRole(...named("dialog", ESSAY_COPY.contextTitle));
    await click(
      context.getByRole(...named("button", ESSAY_COPY.contextModes.after)),
    );
    const neighbor = page.getByRole(
      ...named("button", containing("Flood marks remained")),
    );
    await click(neighbor);
    await expect(field).toHaveText(
      "Flood marks remained. The river turned west.",
    );
    await click(previous);
    await expect(field).toHaveText("The old levees held.");

    await fillEditable(field, "The levees held overnight.");
    await click(outline);
    const leave = page.getByRole(...named("dialog", ESSAY_COPY.unsaved));
    await expect(leave).toBeVisible();
    await click(leave.getByRole(...named("button", ESSAY_COPY.keepWriting)));
    await expect(field).toHaveText("The levees held overnight.");
    await click(outline);
    await click(leave.getByRole(...named("button", ESSAY_COPY.saveAndLeave)));
    await expect(page.getByText(writtenSummary)).toBeVisible();
    await click(page.getByRole(...named("link", ESSAY_COPY.write)));
    await expect(field).toHaveText("The levees held overnight.");

    await fillEditable(field, "A draft I will discard.");
    await revisit(page, "back");
    await expect(leave).toBeVisible();
    await click(leave.getByRole(...named("button", ESSAY_COPY.discard)));
    await expect(page.getByText(writtenSummary)).toBeVisible();

    await click(page.getByRole(...named("link", "The levees held overnight.")));
    await fillEditable(field, "");
    await click(save);
    await expect(page.getByText("11 words · 2 paragraphs")).toBeVisible();
    await click(page.getByRole(...named("link", ESSAY_COPY.write)));
    await expect(field).toHaveText(
      "Flood marks remained. The river turned west.",
    );
    await click(outline);
    await click(page.getByRole(...named("link", ESSAY_COPY.paragraph)));
    await expect(
      page.getByRole(...named("heading", ESSAY_COPY.root)),
    ).toBeVisible();
    await expect(field).toBeEmpty();
  });
});
