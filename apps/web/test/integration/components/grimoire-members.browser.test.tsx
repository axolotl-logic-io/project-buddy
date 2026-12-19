import { MEMBERS_PANEL_LABELS, OWNER, MEMBER, INVITEE, GRIMOIRE_ID, grimoireSidePanelFixture, grimoireMembersFixture, pendingGrimoiresFixture } from "../../../stories/fixtures/components/grimoire-members.fixture.tsx";
import type { JSX } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  inviteToGrimoireAction,
  removeFromGrimoireAction,
} from "@/actions/grimoires/membership-actions.ts";
import type {
  MembershipResult,
  PendingGrimoire,
} from "@/shared/contracts/grimoires/membership.ts";
import {
  GRIMOIRE_MEMBERS_COPY,
  PENDING_COPY,
} from "@/shared/presentation/copy/grimoire-members.ts";
import { GRIMOIRE_STATUS_COPY } from "@/shared/presentation/copy/grimoire-status.ts";
import { THEMES } from "@/shared/presentation/themes/themes.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import {
  grimoireIdFixture,
} from "../../support/id-fixtures.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  settled,
  setViewport,
  tabForward,
  type ViewportSize,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import {
  measureTargets,
  pagePassageWidth,
  smallTargets,
} from "../touch-targets-test-kit.ts";

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);


const REMOVE_OWNER = /remove morgan/iu;
const INVITED_BY_MORGAN = /Morgan invited you/u;
const WORD_BREAK_NAME = "Thursday bread in Portuguese with neighbours";





// A tablet's screen, where the quest sidebar is still a drawer, and a
// common phone's.
const TABLET_VIEWPORT: ViewportSize = { width: 768, height: 1024 };
const SMALL_PHONE_VIEWPORT: ViewportSize = { width: 360, height: 780 };

const GRIMOIRE_A: PendingGrimoire = {
  questId: grimoireIdFixture(),
  name: "Build a kite",
  status: "active",
  invitedBy: "Morgan",
  invitedAt: new Date("2026-11-03T10:00:00Z"),
};
const GRIMOIRE_B: PendingGrimoire = {
  questId: grimoireIdFixture(),
  name: "Learn the banjo",
  status: "deleted",
  invitedBy: undefined,
  invitedAt: new Date("2026-11-04T10:00:00Z"),
};


const invite = vi.mocked(inviteToGrimoireAction);
const remove = vi.mocked(removeFromGrimoireAction);

function members(viewer = OWNER.id): JSX.Element {
  return (
    grimoireMembersFixture({ viewer })
  );
}

// Opens a drawer with member controls to test confirmation dialogs inside it.
async function openSidebarMembers(viewer = OWNER.id): Promise<void> {
  await render(
    grimoireSidePanelFixture({ members, viewer }),
  );
  await page.getByRole(...named("button", MEMBERS_PANEL_LABELS.expand)).click();
  await animationsDone();
}

// Once the page's animations, such as a dialog's pop-in, have finished.
async function animationsDone(): Promise<void> {
  await settled(document, "The page");
}

// The element the browser would hit at the middle of the element: what a
// tap or a click there would reach.
function hitAtMiddle(element: Element): Element | null {
  const box = boxOfNow(element);
  return document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
}

type AnswerInvitation = (request: {
  questId: string;
  accept: boolean;
}) => Promise<MembershipResult>;

function invitations(
  quests: readonly PendingGrimoire[],
  answer: AnswerInvitation = vi.fn<AnswerInvitation>(),
): JSX.Element {
  return pendingGrimoiresFixture({ answer, quests });
}

// A seal's width, the least a name sits from its row's start, and the most
// a row's control sits from its end.
const SEAL_WIDTH = 32;
const ROW_INSET = 16;

describe("quest members", () => {
  beforeEach(() => {
    invite.mockResolvedValue({ kind: "saved" });
    remove.mockResolvedValue({ kind: "saved" });
  });

  describe("a quest's Members tab", () => {
    test("lists the owner, members and invitations by address, and invites by email with the keyboard", {
      tags: ["keyboard-focus"],
    }, async () => {
      invite.mockResolvedValue({
        kind: "saved",
        message:
          GRIMOIRE_MEMBERS_COPY.invitationResult.invited("ash@example.test"),
      });
      await render(members());
      const list = page.getByRole(
        ...named("list", GRIMOIRE_MEMBERS_COPY.passageLabel),
      );

      await expect.element(list.getByText("Morgan (you)")).toBeVisible();
      await expect
        .element(list.getByText(GRIMOIRE_MEMBERS_COPY.owner))
        .toBeVisible();
      await expect.element(list.getByText("Rae")).toBeVisible();
      await expect.element(list.getByText(INVITEE.displayName)).toBeVisible();
      await expect
        .element(list.getByText(GRIMOIRE_MEMBERS_COPY.invited))
        .toBeVisible();
      await expect
        .element(
          page.getByRole(
            ...named(
              "button",
              GRIMOIRE_MEMBERS_COPY.withdrawLabel(INVITEE.displayName),
            ),
          ),
        )
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", REMOVE_OWNER)))
        .not.toBeInTheDocument();

      const email = page.getByRole(
        ...named("textbox", GRIMOIRE_MEMBERS_COPY.emailLabel),
      );
      await settled();

      expect(boxOfNow(email).bottom).toBeLessThan(boxOfNow(list).top);

      const [owner, member, invited] = list.getByRole("listitem").elements();

      expect(owner).toHaveProperty(
        "textContent",
        expect.stringContaining("Morgan (you)"),
      );
      expect(member).toHaveProperty(
        "textContent",
        expect.stringContaining("Rae"),
      );
      expect(invited).toHaveProperty(
        "textContent",
        expect.stringContaining(INVITEE.displayName),
      );

      await email.fill("ash@example.test");
      await userEvent.keyboard("{Enter}");

      await expect
        .element(
          page.getByText(
            GRIMOIRE_MEMBERS_COPY.invitationResult.invited("ash@example.test"),
          ),
        )
        .toBeVisible();
      await expect.element(email).toHaveValue("");
      expect(invite).toHaveBeenCalledWith({
        questId: GRIMOIRE_ID,
        email: "ash@example.test",
      });
    });

    test("after Invite is clicked, focus returns to the address, which a refused invitation keeps", {
      tags: ["feedback-recovery"],
    }, async () => {
      invite.mockResolvedValue({
        kind: "problem",
        text: GRIMOIRE_MEMBERS_COPY.limited,
      });
      await render(members());
      const email = page.getByRole(
        ...named("textbox", GRIMOIRE_MEMBERS_COPY.emailLabel),
      );
      await email.fill("ash@example.test");
      await page
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.invite))
        .click();

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(GRIMOIRE_MEMBERS_COPY.limited);
      await expect.element(email).toHaveValue("ash@example.test");
      await expect.element(email).toHaveFocus();

      invite.mockResolvedValue({
        kind: "problem",
        text: GRIMOIRE_MEMBERS_COPY.inGrimoire("rae@example.test"),
      });
      await email.fill("rae@example.test");
      await page
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.invite))
        .click();

      await expect
        .element(
          page.getByText(GRIMOIRE_MEMBERS_COPY.inGrimoire("rae@example.test")),
        )
        .toBeVisible();
      await expect.element(email).toHaveValue("rae@example.test");
      await expect.element(email).toHaveFocus();

      invite.mockResolvedValue({
        kind: "saved",
        message:
          GRIMOIRE_MEMBERS_COPY.invitationResult.invited("rae@example.test"),
      });
      await page
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.invite))
        .click();

      await expect
        .element(
          page.getByText(
            GRIMOIRE_MEMBERS_COPY.invitationResult.invited("rae@example.test"),
          ),
        )
        .toBeVisible();
      await expect.element(email).toHaveValue("");
      await expect.element(email).toHaveFocus();
    });

    test("removing a member asks first and reports success", {
      tags: ["feedback-recovery"],
    }, async () => {
      remove.mockResolvedValue({
        kind: "saved",
        message: GRIMOIRE_MEMBERS_COPY.removed,
      });
      await render(members());
      await page
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.removeLabel("Rae")))
        .click();

      await expect
        .element(
          page
            .getByRole("alertdialog")
            .getByText(GRIMOIRE_MEMBERS_COPY.removeConfirm("Rae")),
        )
        .toBeVisible();
      expect(remove).not.toHaveBeenCalled();

      await page
        .getByRole("alertdialog")
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.remove))
        .click();

      await expect
        .element(page.getByText(GRIMOIRE_MEMBERS_COPY.removed))
        .toBeVisible();
      expect(remove).toHaveBeenCalledWith({
        questId: GRIMOIRE_ID,
        person: MEMBER.id,
      });
    });

    test("a member may withdraw an invitation without confirming, and focus stays in the tab", {
      tags: ["keyboard-focus"],
    }, async () => {
      remove.mockResolvedValue({
        kind: "saved",
        message: GRIMOIRE_MEMBERS_COPY.removed,
      });
      await render(members(MEMBER.id));

      await expect
        .element(
          page.getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.leave)),
        )
        .toBeVisible();

      await page
        .getByRole(
          ...named(
            "button",
            GRIMOIRE_MEMBERS_COPY.withdrawLabel(INVITEE.displayName),
          ),
        )
        .click();

      await expect
        .element(page.getByText(GRIMOIRE_MEMBERS_COPY.removed))
        .toBeVisible();
      expect(remove).toHaveBeenCalledWith({
        questId: GRIMOIRE_ID,
        person: INVITEE.id,
      });
      await expect
        .element(page.getByText(GRIMOIRE_MEMBERS_COPY.heading))
        .toHaveFocus();
    });
  });

  describe("member management inside a drawer", () => {
    test.for([
      NARROWEST_VIEWPORT,
      SMALL_PHONE_VIEWPORT,
      PHONE_VIEWPORT,
      TABLET_VIEWPORT,
    ])(
      "at $width px, Remove asks above the drawer, keeps focus in its question, and Cancel and Remove work by touch and keyboard",
      {
        tags: ["keyboard-focus"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await openSidebarMembers();
        const drawer = page.getByRole(
          ...named("dialog", MEMBERS_PANEL_LABELS.label),
        );

        await expect.element(drawer).toBeVisible();

        await drawer
          .getByRole(
            ...named("button", GRIMOIRE_MEMBERS_COPY.removeLabel("Rae")),
          )
          .click();
        const question = page.getByRole("alertdialog");

        await expect.element(question).toBeVisible();

        const cancel = question.getByRole(
          ...named("button", GRIMOIRE_MEMBERS_COPY.removeCancel),
        );
        const confirm = question.getByRole(
          ...named("button", GRIMOIRE_MEMBERS_COPY.remove),
        );
        // Shown above the drawer: a tap at its buttons reaches them.
        await animationsDone();

        expect(hitAtMiddle(cancel.element())).toBe(cancel.element());
        expect(hitAtMiddle(confirm.element())).toBe(confirm.element());
        await expect.element(cancel).toHaveFocus();

        // Three presses from Cancel end on Remove only if focus wraps
        // within the question, never reaching the drawer behind it.
        await tabForward();
        await tabForward();
        await tabForward();

        await expect.element(confirm).toHaveFocus();

        await cancel.click();

        await expect.element(question).not.toBeInTheDocument();
        await expect.element(drawer).toBeVisible();
        expect(remove).not.toHaveBeenCalled();

        await drawer
          .getByRole(
            ...named("button", GRIMOIRE_MEMBERS_COPY.removeLabel("Rae")),
          )
          .click();
        await animationsDone();

        await expect.element(cancel).toHaveFocus();

        await tabForward();

        await expect.element(confirm).toHaveFocus();

        const removing = holdAction(remove);
        await userEvent.keyboard("{Enter}");

        await expect(removing.called).resolves.toStrictEqual([
          { questId: GRIMOIRE_ID, person: MEMBER.id },
        ]);

        await expect.element(question).not.toBeInTheDocument();

        removing.answer({
          kind: "saved",
          message: GRIMOIRE_MEMBERS_COPY.removed,
        });

        await expect
          .element(drawer.getByText(GRIMOIRE_MEMBERS_COPY.removed))
          .toBeVisible();
      },
    );

    test("at 390 px, Escape and Stay in quest cancel Leave without closing the drawer, and Leave quest leaves", {
      tags: ["keyboard-focus"],
    }, async () => {
      await setViewport(PHONE_VIEWPORT);
      await openSidebarMembers(MEMBER.id);
      const drawer = page.getByRole(
        ...named("dialog", MEMBERS_PANEL_LABELS.label),
      );
      const leave = drawer.getByRole(
        ...named("button", GRIMOIRE_MEMBERS_COPY.leave),
      );
      const question = page.getByRole("alertdialog");

      await leave.click();

      await expect.element(question).toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(question).not.toBeInTheDocument();
      await expect.element(drawer).toBeVisible();

      await leave.click();
      const stay = question.getByRole(
        ...named("button", GRIMOIRE_MEMBERS_COPY.leaveCancel),
      );
      await animationsDone();

      expect(hitAtMiddle(stay.element())).toBe(stay.element());

      await stay.click();

      await expect.element(question).not.toBeInTheDocument();
      expect(remove).not.toHaveBeenCalled();

      await leave.click();
      const confirm = question.getByRole(
        ...named("button", GRIMOIRE_MEMBERS_COPY.leaveConfirmButton),
      );
      await animationsDone();

      expect(hitAtMiddle(confirm.element())).toBe(confirm.element());

      const leaving = holdAction(remove);
      await confirm.click();

      await expect(leaving.called).resolves.toStrictEqual([
        { questId: GRIMOIRE_ID, person: MEMBER.id },
      ]);

      leaving.answer({ kind: "saved" });
    });

    test("at 1280 px the sidebar is no drawer, and Remove still asks first", {
      tags: ["visual-pointer"],
    }, async () => {
      remove.mockResolvedValue({
        kind: "saved",
        message: GRIMOIRE_MEMBERS_COPY.removed,
      });
      await setViewport(LAPTOP_VIEWPORT);
      await openSidebarMembers();
      await page
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.removeLabel("Rae")))
        .click();
      const confirm = page
        .getByRole("alertdialog")
        .getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.remove));
      await animationsDone();

      expect(hitAtMiddle(confirm.element())).toBe(confirm.element());

      await confirm.click();

      await expect
        .element(page.getByText(GRIMOIRE_MEMBERS_COPY.removed))
        .toBeVisible();
    });
  });

  describe("Members rows", () => {
    test.for([SMALL_PHONE_VIEWPORT, TABLET_VIEWPORT, LAPTOP_VIEWPORT])(
      "keep each name beside its seal, with the control at the row's end, at $width px",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        applyTheme();
        await render(members());
        await settled();
        const row = boxOfNow(
          page
            .getByRole(...named("list", GRIMOIRE_MEMBERS_COPY.passageLabel))
            .getByRole("listitem")
            .filter({ hasText: "Rae" }),
        );
        const nameBox = boxOfNow(page.getByText("Rae", { exact: true }));
        const removeBox = boxOfNow(
          page.getByRole(
            ...named("button", GRIMOIRE_MEMBERS_COPY.removeLabel("Rae")),
          ),
        );

        // The seal sits between the row's start and the name.
        expect(nameBox.left - row.left).toBeGreaterThan(SEAL_WIDTH);
        expect(removeBox.left).toBeGreaterThan(nameBox.right);
        expect(row.right - removeBox.right).toBeGreaterThanOrEqual(0);
        expect(row.right - removeBox.right).toBeLessThanOrEqual(ROW_INSET);
        expect(removeBox.top).toBeLessThan(nameBox.bottom);
      },
    );
  });

  describe("invitations on Quests", () => {
    test("accepting one invitation with the keyboard says where the quest is now and leaves the other pending", {
      tags: ["keyboard-focus"],
    }, async () => {
      const answer = vi.fn<AnswerInvitation>(
        async (): Promise<MembershipResult> => ({ kind: "done" }),
      );
      await render(invitations([GRIMOIRE_A, GRIMOIRE_B], answer));

      await expect
        .element(page.getByRole(...named("list", PENDING_COPY.label)))
        .toBeVisible();
      expect(
        page
          .getByRole(...named("list", PENDING_COPY.label))
          .getByRole("listitem")
          .elements(),
      ).toHaveLength(2);
      await expect.element(page.getByText(INVITED_BY_MORGAN)).toBeVisible();

      page
        .getByRole(
          ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_A.name)),
        )
        .element()
        .focus();
      await userEvent.keyboard("{Enter}");

      const accepted = PENDING_COPY.accepted(
        GRIMOIRE_A.name,
        GRIMOIRE_STATUS_COPY.labels.active,
      );

      await expect
        .element(page.getByRole("status").filter({ hasText: accepted }))
        .toBeVisible();
      expect(accepted).toContain("Active");
      await expect
        .element(page.getByRole(...named("link", PENDING_COPY.open)))
        .toHaveAttribute("href", `/grimoires/${GRIMOIRE_A.questId}`);
      await expect
        .element(
          page.getByRole(
            ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_B.name)),
          ),
        )
        .toBeVisible();
      expect(page.getByRole("listitem").elements()).toHaveLength(1);
      await expect
        .element(page.getByRole("listitem").getByText(GRIMOIRE_B.name))
        .toBeVisible();
      expect(answer).toHaveBeenCalledWith({
        questId: GRIMOIRE_A.questId,
        accept: true,
      });
    });

    test("an invitation already answered elsewhere says so, and leaves the list at once", {
      tags: ["feedback-recovery"],
    }, async () => {
      const answer = vi.fn<AnswerInvitation>(
        async (): Promise<MembershipResult> => ({ kind: "failed" }),
      );
      await render(invitations([GRIMOIRE_A, GRIMOIRE_B], answer));
      await page
        .getByRole(
          ...named("button", PENDING_COPY.declineLabel(GRIMOIRE_B.name)),
        )
        .click();

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(PENDING_COPY.failed);
      await expect
        .element(
          page.getByRole(
            ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_B.name)),
          ),
        )
        .not.toBeInTheDocument();
      await expect
        .element(
          page.getByRole(
            ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_A.name)),
          ),
        )
        .toBeVisible();
    });
  });

  describe("members and invitations on phones", () => {
    const cases = [NARROWEST_VIEWPORT, PHONE_VIEWPORT].flatMap((viewport) =>
      THEMES.map((theme) => ({ viewport, theme })),
    );

    test.for(cases)(
      "fit $viewport.width px in $theme",
      {
        tags: ["visual-pointer"],
      },
      async ({ viewport, theme }) => {
        applyTheme(theme);
        await setViewport(viewport);
        const view = await render(members(MEMBER.id));

        await expect
          .element(
            page.getByRole(...named("button", GRIMOIRE_MEMBERS_COPY.invite)),
          )
          .toBeVisible();
        expect(pagePassageWidth()).toBeLessThanOrEqual(viewport.width);
        expect(smallTargets(await measureTargets())).toStrictEqual([]);

        await view.rerender(invitations([GRIMOIRE_A, GRIMOIRE_B]));

        await expect
          .element(
            page.getByRole(
              ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_A.name)),
            ),
          )
          .toBeVisible();
        expect(pagePassageWidth()).toBeLessThanOrEqual(viewport.width);
        expect(smallTargets(await measureTargets())).toStrictEqual([]);
      },
    );

    test.for([NARROWEST_VIEWPORT, SMALL_PHONE_VIEWPORT])(
      "at $width px an invitation puts Accept and Decline beneath an unbroken name",
      {
        tags: ["visual-pointer"],
      },
      async (viewport) => {
        await setViewport(viewport);
        await render(invitations([{ ...GRIMOIRE_A, name: WORD_BREAK_NAME }]));
        const title = page.getByText(WORD_BREAK_NAME).element();
        await settled();
        const accept = boxOfNow(
          page.getByRole(
            ...named("button", PENDING_COPY.acceptLabel(WORD_BREAK_NAME)),
          ),
        );

        expect(accept.top).toBeGreaterThanOrEqual(boxOfNow(title).bottom);

        // Each word of the name fits on a line: none is split.
        const range = document.createRange();
        range.selectNodeContents(title);
        const lines = new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top)),
        );

        expect(lines.size).toBeLessThanOrEqual(
          WORD_BREAK_NAME.split(" ").length,
        );

        for (const word of WORD_BREAK_NAME.split(" ")) {
          const start = WORD_BREAK_NAME.indexOf(word);
          const node = title.firstChild;
          requireTestCondition(node !== null, "The name has no text");
          const wordRange = document.createRange();
          wordRange.setStart(node, start);
          wordRange.setEnd(node, start + word.length);
          const tops = new Set(
            [...wordRange.getClientRects()].map((rect) => Math.round(rect.top)),
          );

          expect(tops.size, word).toBe(1);
        }
      },
    );

    test("at 768 px an invitation keeps Accept and Decline beside the name", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(TABLET_VIEWPORT);
      await render(invitations([GRIMOIRE_A]));
      await settled();
      const title = boxOfNow(page.getByText(GRIMOIRE_A.name));
      const accept = boxOfNow(
        page.getByRole(
          ...named("button", PENDING_COPY.acceptLabel(GRIMOIRE_A.name)),
        ),
      );

      expect(accept.top).toBeLessThan(title.bottom);
      expect(accept.left).toBeGreaterThan(title.right);
    });
  });
});
