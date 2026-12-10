import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import RitePage from "@/app/(stream)/(site)/(workspace)/grimoire/[riteId]/page.tsx";
import GrimoirePage from "@/app/(stream)/(site)/(workspace)/grimoire/page.tsx";
import { BUILT_IN_RITES, type Rite } from "@/rites/rite.ts";
import { changeRiteAction } from "@/rites/rite-actions.ts";
import { listRites, readRite } from "@/rites/rite-store.ts";
import { FINDER_COPY } from "@/ui/copy/finder.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { TEXT_LIST_COPY } from "@/ui/copy/text-list.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import {
  boxOf,
  boxOfNow,
  LAPTOP_VIEWPORT,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { chooseOption } from "../../support/stable/combobox.browser.ts";
import { named } from "../../support/stable/named.ts";
import { SIGNED_IN_USER, signInAs } from "../auth/current-user-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

vi.mock(
  import("next/navigation"),
  () => import("../components/router-test-kit.ts"),
);
vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

// Noon UTC, so the day is the same in every zone the tests run in.
const ACTIVE_PLAN: Rite = {
  id: "0b6c3d8e-1f2a-4b5c-8d9e-0f1a2b3c4d5e",
  name: "Plan",
  source: "own",
  firstMessage: "Plan begins.",
  replies: ["First reply"],
  order: "random",
  loop: true,
  finalReply: "",
};
const PLAN: Rite = {
  ...ACTIVE_PLAN,
  forgottenAt: new Date("2026-11-20T12:00:00Z"),
};
const SKETCH: Rite = {
  id: "1c7d4e9f-2a3b-4c5d-9e0f-1a2b3c4d5e6f",
  name: "Sketch",
  source: "own",
  firstMessage: "Sketch begins.",
  replies: ["Draw it"],
  order: "random",
  loop: true,
  finalReply: "",
  forgottenAt: new Date("2026-11-18T12:00:00Z"),
};
const LONG_NAME =
  "Brainstormingwithoutanybreaksatallinthisveryverylongritename";

const PLAN_FORGOTTEN_ON = /^Forgotten Nov 20, 2026$/u;
const EMPTY_FORGOTTEN = /^You have no forgotten rites\./u;
const PLAN_RESTORED = /^“Plan” is restored/u;
const ONE_REPLY = /\b1 reply\b/u;
const SCROLL_MEANING = /\{scroll\}the scroll’s name/u;

type SearchParams = Record<string, string>;

// The store's answer: the active rites, or the forgotten ones.
function storeHolds(active: readonly Rite[], forgotten: readonly Rite[]): void {
  vi.mocked(listRites).mockImplementation((_user, wanted) => {
    if (wanted === true) {
      return Promise.resolve([...forgotten]);
    }
    return Promise.resolve([...active]);
  });
}

// A rite's row in the finder, by its name.
function row(name: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("listitem").filter({
    has: page.getByRole(...named("link", name)),
  });
}

async function renderForgottenTab(
  search: SearchParams = {},
): Promise<Awaited<ReturnType<typeof render>>> {
  return render(await forgottenTab(search));
}

function forgottenTab(search: SearchParams): ReturnType<typeof GrimoirePage> {
  return GrimoirePage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve({ filter: "forgotten", ...search }),
  });
}

// What the next form submitted to changeRiteAction holds, once it is
// submitted. The change is answered at once.
async function nextChange(): Promise<Record<string, FormDataEntryValue>> {
  const change = holdAction(vi.mocked(changeRiteAction));
  const [form] = await change.called;
  change.answer();
  return Object.fromEntries(form);
}

describe("Grimoire", () => {
  beforeEach(() => {
    signInAs(SIGNED_IN_USER);
  });

  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe("use_case_grimoire_page", () => {
    test("opens on the tab and search in its address, and each row opens its rite", {
      tags: ["navigation-context"],
    }, async () => {
      storeHolds([...BUILT_IN_RITES, ACTIVE_PLAN], [SKETCH]);
      await render(
        await GrimoirePage({
          params: Promise.resolve({}),
          searchParams: Promise.resolve({ filter: "built-in", q: "capt" }),
        }),
      );

      await expect
        .element(
          page.getByRole(...named("searchbox", GRIMOIRE_COPY.searchLabel)),
        )
        .toHaveValue("capt");
      await expect
        .element(page.getByRole(...named("tab", "Built-in 1")))
        .toHaveAttribute("aria-selected", "true");
      await expect
        .element(page.getByRole(...named("link", "Capture")))
        .toHaveAttribute("href", "/grimoire/capture");
      await expect
        .element(page.getByRole(...named("link", "Brainstorm")))
        .not.toBeInTheDocument();
    });

    test("finds rites by name or first message as the user types, and counts each tab's matches", async () => {
      storeHolds([...BUILT_IN_RITES, ACTIVE_PLAN], [SKETCH]);
      await render(
        await GrimoirePage({
          params: Promise.resolve({}),
          searchParams: Promise.resolve({}),
        }),
      );
      const all = BUILT_IN_RITES.length + 1;

      await expect
        .element(page.getByRole(...named("tab", `All ${all}`)))
        .toHaveAttribute("aria-selected", "true");
      await expect
        .element(page.getByRole(...named("tab", "Yours 1")))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("tab", "Forgotten 1")))
        .toBeVisible();
      await expect.element(row("Plan")).toMatchTextContent(ONE_REPLY);
      await expect
        .element(
          row("Capture").getByText(GRIMOIRE_COPY.builtInTag, { exact: true }),
        )
        .toBeVisible();

      const search = page.getByRole(
        ...named("searchbox", GRIMOIRE_COPY.searchLabel),
      );
      await search.fill("plan begins");

      await expect.element(row("Plan")).toBeVisible();
      await expect.element(row("Capture")).not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("tab", "Built-in 0")))
        .toBeVisible();

      await page.getByRole(...named("button", FINDER_COPY.clear)).click();

      await expect.element(search).toHaveValue("");
      await expect.element(search).toHaveFocus();
      await expect.element(row("Capture")).toBeVisible();
    });

    test("sets each placeholder in a first message apart from its words", {
      tags: ["discoverability"],
    }, async () => {
      storeHolds([...BUILT_IN_RITES], []);
      await render(
        await GrimoirePage({
          params: Promise.resolve({}),
          searchParams: Promise.resolve({ q: "capture" }),
        }),
      );

      await expect
        .element(row("Capture").getByText("{scroll}", { exact: true }))
        .toBeVisible();
    });

    test("explains how to get an own rite in Yours when there is none", {
      tags: ["discoverability"],
    }, async () => {
      storeHolds([...BUILT_IN_RITES], []);
      await render(
        await GrimoirePage({
          params: Promise.resolve({}),
          searchParams: Promise.resolve({}),
        }),
      );
      await page.getByRole(...named("tab", "Yours 0")).click();

      await expect
        .element(
          page.getByText("You have no rites of your own yet.", {
            exact: false,
          }),
        )
        .toBeVisible();
    });

    test("a built-in rite reads as read-only, with Make a copy and the placeholders explained", {
      tags: ["discoverability"],
    }, async () => {
      const [capture] = BUILT_IN_RITES;
      vi.mocked(readRite).mockResolvedValue(capture);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: "capture" }),
          searchParams: Promise.resolve({}),
        }),
      );

      await expect
        .element(page.getByText(GRIMOIRE_COPY.sources["built-in"]))
        .toBeVisible();
      await expect
        .element(page.getByText(GRIMOIRE_COPY.readOnly))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.copy)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.forget)))
        .not.toBeInTheDocument();
      expect(page.getByRole("textbox").elements()).toHaveLength(0);

      const legend = page.getByRole(
        ...named("region", GRIMOIRE_COPY.placeholders),
      );

      await expect.element(legend).toMatchTextContent(SCROLL_MEANING);
    });

    test("the user's own rite opens in the editor, with Make a copy and Forget above it", {
      tags: ["discoverability"],
    }, async () => {
      vi.mocked(readRite).mockResolvedValue(ACTIVE_PLAN);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: ACTIVE_PLAN.id }),
          searchParams: Promise.resolve({}),
        }),
      );

      await expect
        .element(page.getByText(GRIMOIRE_COPY.sources.own))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("textbox", GRIMOIRE_COPY.name)))
        .toHaveValue("Plan");
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.copy)))
        .toBeVisible();

      const forget = nextChange();
      await page.getByRole(...named("button", GRIMOIRE_COPY.forget)).click();

      await expect(forget).resolves.toStrictEqual({
        id: ACTIVE_PLAN.id,
        change: "forget",
      });
    });
  });

  describe("use_case_turn_on_rites", () => {
    test("a user who hasn't turned on Rites finds no Grimoire and no rite", {
      tags: ["navigation-context"],
    }, async () => {
      signInAs({ ...SIGNED_IN_USER, ritesEnabled: false });
      storeHolds([...BUILT_IN_RITES], []);
      vi.mocked(readRite).mockResolvedValue(BUILT_IN_RITES[0]);
      const grimoire = await render(
        await GrimoirePage({
          params: Promise.resolve({}),
          searchParams: Promise.resolve({}),
        }),
      );

      await expect
        .element(page.getByText(PROBLEMS_COPY.pageNotFound))
        .toBeVisible();
      await expect
        .element(
          page.getByRole(...named("searchbox", GRIMOIRE_COPY.searchLabel)),
        )
        .not.toBeInTheDocument();

      await grimoire.unmount();

      await render(
        await RitePage({
          params: Promise.resolve({ riteId: "capture" }),
          searchParams: Promise.resolve({}),
        }),
      );

      await expect
        .element(page.getByText(PROBLEMS_COPY.pageNotFound))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.copy)))
        .not.toBeInTheDocument();
    });
  });

  describe("use_case_reply_order", () => {
    const steps: Rite = {
      ...ACTIVE_PLAN,
      replies: ["First step", "Second step"],
      order: "ordered",
    };

    test("numbers the replies of a rite in order, and bullets them once it picks at random", async () => {
      vi.mocked(readRite).mockResolvedValue(steps);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: steps.id }),
          searchParams: Promise.resolve({}),
        }),
      );
      const replies = page.getByRole(...named("list", GRIMOIRE_COPY.replies));

      await expect
        .element(replies.getByText("1.", { exact: true }))
        .toBeVisible();
      await expect
        .element(replies.getByText("2.", { exact: true }))
        .toBeVisible();

      await chooseOption(
        page.getByRole(...named("combobox", GRIMOIRE_COPY.order)),
        "Random, without repeats",
      );

      await expect
        .element(replies.getByText("1.", { exact: true }))
        .not.toBeInTheDocument();
      expect(
        replies.getByText(TEXT_LIST_COPY.bullet, { exact: true }).elements(),
      ).toHaveLength(steps.replies.length);
    });

    test("a read-only rite numbers its replies in order, and shows its ending and final reply", async () => {
      const concluding: Rite = {
        ...steps,
        loop: false,
        finalReply: "That is the plan.",
        forgottenAt: new Date("2026-11-20T12:00:00Z"),
      };
      vi.mocked(readRite).mockResolvedValue(concluding);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: concluding.id }),
          searchParams: Promise.resolve({}),
        }),
      );
      const [first] = concluding.replies;
      const list = page
        .getByRole("list")
        .filter({ has: page.getByText(first ?? "", { exact: true }) })
        .element();

      expect(list.tagName).toBe("OL");
      await expect
        .element(page.getByText(GRIMOIRE_COPY.orders.ordered))
        .toBeVisible();
      await expect
        .element(page.getByText(GRIMOIRE_COPY.endingFacts.conclude))
        .toBeVisible();
      await expect
        .element(page.getByText(concluding.finalReply, { exact: true }))
        .toBeVisible();
    });

    test("asks for a final reply only for a rite that concludes", {
      tags: ["discoverability"],
    }, async () => {
      vi.mocked(readRite).mockResolvedValue(steps);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: steps.id }),
          searchParams: Promise.resolve({}),
        }),
      );
      const finalReply = page.getByRole(
        ...named("textbox", GRIMOIRE_COPY.finalReply),
      );

      await expect.element(finalReply).not.toBeInTheDocument();

      await chooseOption(
        page.getByRole(...named("combobox", GRIMOIRE_COPY.ending)),
        "Conclude with a final reply",
      );

      await expect.element(finalReply).toBeVisible();
    });
  });

  describe("use_case_view_retirement", () => {
    test("lists forgotten rites in the order given, with the day each was forgotten and its actions", {
      tags: ["discoverability"],
    }, async () => {
      storeHolds([], [PLAN, SKETCH]);
      await renderForgottenTab();

      expect(listRites).toHaveBeenCalledWith(SIGNED_IN_USER.id, true);

      const names = page.getByRole("tabpanel").getByRole("link").elements();

      expect(names.map((name) => name.textContent)).toStrictEqual([
        "Plan",
        "Sketch",
      ]);

      const plan = row("Plan");

      await expect.element(plan.getByText(PLAN_FORGOTTEN_ON)).toBeVisible();
      await expect
        .element(plan.getByRole(...named("link", "Plan")))
        .toHaveAttribute("href", `/grimoire/${PLAN.id}`);
      await expect
        .element(plan.getByRole(...named("button", GRIMOIRE_COPY.restore)))
        .toBeVisible();
      await expect
        .element(plan.getByRole(...named("button", GRIMOIRE_COPY.delete)))
        .toBeVisible();
    });

    test("searches the forgotten rites by name and explains no matches", async () => {
      storeHolds([], [PLAN, SKETCH]);
      await renderForgottenTab({ q: "sket" });

      await expect.element(row("Sketch")).toBeVisible();
      await expect.element(row("Plan")).not.toBeInTheDocument();

      await page
        .getByRole(...named("searchbox", GRIMOIRE_COPY.searchLabel))
        .fill("nothing like it");

      await expect
        .element(page.getByText(GRIMOIRE_COPY.noMatches))
        .toBeVisible();
    });

    test("explains an empty Forgotten tab as copy, not a notice", {
      tags: ["feedback-recovery"],
    }, async () => {
      storeHolds([], []);
      await renderForgottenTab();

      await expect.element(page.getByText(EMPTY_FORGOTTEN)).toBeVisible();
      expect(page.getByRole("status").elements()).toHaveLength(0);
      expect(page.getByRole("listitem").elements()).toHaveLength(0);
    });

    test("shows a forgotten rite's first message and replies as read-only text with its restore and delete controls", async () => {
      vi.mocked(readRite).mockResolvedValue(PLAN);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: PLAN.id }),
          searchParams: Promise.resolve({}),
        }),
      );

      await expect.element(page.getByText("Plan begins.")).toBeVisible();
      await expect.element(page.getByText("First reply")).toBeVisible();
      expect(page.getByRole("textbox").elements()).toHaveLength(0);
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.restore)))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", GRIMOIRE_COPY.delete)))
        .toBeVisible();
    });

    test.for(["light", "dark"] satisfies readonly ("light" | "dark")[])(
      "at 320 px in %s mode, names wrap beside the reply count, actions wrap beneath and the notice wraps",
      {
        tags: ["visual-pointer"],
      },
      async (mode) => {
        applyTheme("parchment", mode);
        await setViewport(NARROWEST_VIEWPORT);
        const long = { ...PLAN, name: LONG_NAME };
        storeHolds([], [long]);
        vi.mocked(readRite).mockResolvedValue(long);
        await renderForgottenTab({ changed: "forget", rite: PLAN.id });

        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          NARROWEST_VIEWPORT.width,
        );

        const card = await boxOf(row(LONG_NAME));
        const name = boxOfNow(page.getByRole(...named("link", LONG_NAME)));
        const count = boxOfNow(row(LONG_NAME).getByText("1 reply"));

        expect(name.right).toBeLessThanOrEqual(count.left);

        for (const action of ["Restore", "Delete forever"]) {
          const box = boxOfNow(page.getByRole(...named("button", action)));

          expect(box.top).toBeGreaterThanOrEqual(name.bottom);
          expect(box.right).toBeLessThanOrEqual(card.right);
          expect(box.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX);
        }
        const notice = boxOfNow(page.getByRole("status"));

        expect(notice.right).toBeLessThanOrEqual(NARROWEST_VIEWPORT.width);
      },
    );
  });

  describe("use_case_restore_retired_definition", () => {
    test("after its card goes, a persistent notice names the restored rite and holds the focus", {
      tags: ["keyboard-focus"],
    }, async () => {
      storeHolds([], [PLAN, SKETCH]);
      const view = await renderForgottenTab();
      const restore = nextChange();
      await row("Plan")
        .getByRole(...named("button", GRIMOIRE_COPY.restore))
        .click();

      await expect(restore).resolves.toStrictEqual({
        id: PLAN.id,
        change: "restore",
      });

      storeHolds([], [SKETCH]);
      vi.mocked(readRite).mockResolvedValue(ACTIVE_PLAN);
      await view.rerender(
        await forgottenTab({ changed: "restore", rite: PLAN.id }),
      );
      const notice = page.getByRole("status");

      await expect.element(notice).toMatchTextContent(PLAN_RESTORED);
      await expect.element(notice).toHaveFocus();
      await expect.element(row("Plan")).not.toBeInTheDocument();
      expect(readRite).toHaveBeenLastCalledWith(
        SIGNED_IN_USER.id,
        PLAN.id,
        true,
      );
    });

    test("a change naming no rite of the user's shows no notice", {
      tags: ["feedback-recovery"],
    }, async () => {
      storeHolds([], [SKETCH]);
      vi.mocked(readRite).mockResolvedValue(undefined);
      await renderForgottenTab({ changed: "restore", rite: PLAN.id });

      await expect.element(row("Sketch")).toBeVisible();
      expect(page.getByRole("status").elements()).toHaveLength(0);
    });
  });

  describe("use_case_delete_retired_definition", () => {
    test("cancels on Keep forgotten and names the rite in the dialog", async () => {
      expect.hasAssertions();

      storeHolds([], [PLAN, SKETCH]);
      await renderForgottenTab();
      const trigger = page
        .getByRole("listitem")
        .filter({ has: page.getByRole(...named("link", "Plan")) })
        .getByRole(...named("button", GRIMOIRE_COPY.delete));
      await trigger.click();
      const dialog = page.getByRole("alertdialog");

      await expect
        .element(dialog.getByRole("heading"))
        .toHaveTextContent("Delete “Plan” forever?");

      await dialog
        .getByRole(...named("button", GRIMOIRE_COPY.keepForgotten))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(trigger).toHaveFocus();
      expect(changeRiteAction).not.toHaveBeenCalled();
    });

    test("confirming submits the deletion, and the notice holds the focus once the card goes", {
      tags: ["keyboard-focus"],
    }, async () => {
      storeHolds([], [PLAN, SKETCH]);
      const view = await renderForgottenTab();
      const deletion = nextChange();
      await page
        .getByRole("listitem")
        .filter({ has: page.getByRole(...named("link", "Plan")) })
        .getByRole(...named("button", GRIMOIRE_COPY.delete))
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole(...named("button", GRIMOIRE_COPY.delete))
        .click();

      await expect(deletion).resolves.toStrictEqual({
        id: PLAN.id,
        change: "delete",
      });

      storeHolds([], [SKETCH]);
      await view.rerender(
        await forgottenTab({ changed: "delete", rite: PLAN.id }),
      );
      const notice = page.getByRole("status");

      await expect
        .element(notice)
        .toHaveTextContent(GRIMOIRE_COPY.changed.delete);
      await expect.element(notice).toHaveFocus();
      await expect.element(row("Plan")).not.toBeInTheDocument();
    });

    test("the read-only view asks before deleting, and Keep forgotten keeps the rite", {
      tags: ["discoverability"],
    }, async () => {
      vi.mocked(readRite).mockResolvedValue(PLAN);
      await render(
        await RitePage({
          params: Promise.resolve({ riteId: PLAN.id }),
          searchParams: Promise.resolve({}),
        }),
      );
      await page.getByRole(...named("button", GRIMOIRE_COPY.delete)).click();
      const dialog = page.getByRole("alertdialog");

      await expect
        .element(dialog.getByRole("heading"))
        .toHaveTextContent("Delete “Plan” forever?");

      await dialog
        .getByRole(...named("button", GRIMOIRE_COPY.keepForgotten))
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(changeRiteAction).not.toHaveBeenCalled();

      const deletion = nextChange();
      await page.getByRole(...named("button", GRIMOIRE_COPY.delete)).click();
      await page
        .getByRole("alertdialog")
        .getByRole(...named("button", GRIMOIRE_COPY.delete))
        .click();

      await expect(deletion).resolves.toStrictEqual({
        id: PLAN.id,
        change: "delete",
      });
    });

    test("a refused change says the rite is unavailable", {
      tags: ["feedback-recovery"],
    }, async () => {
      storeHolds([], [SKETCH]);
      await renderForgottenTab({ changed: "unavailable" });

      await expect
        .element(page.getByRole("status"))
        .toHaveTextContent(GRIMOIRE_COPY.unavailable);
    });
  });
});
