import { beforeEach, describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import {
  boxOf,
  boxOfNow,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  setViewport,
  tabForward,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

import { applyTheme } from "../themes/theme-test-kit.ts";

const WARNING = "This quest is completed. ";
const RESTORE = "Restore this quest";
const SAVED = "Saved.";
const FAILED = "Could not save. Try again.";
const NAME = "Name";
const REQUIRED = "Enter a name.";

describe.each(["light", "dark"] satisfies readonly ("light" | "dark")[])(
  "page notices in %s mode",
  (mode) => {
    beforeEach(async () => {
      applyTheme("parchment", mode);
      await setViewport(NARROWEST_VIEWPORT);
    });

    test("static warning keeps its link readable and keyboard reachable", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(
        <Notice>
          {WARNING}
          <a href="#restore">{RESTORE}</a>
        </Notice>,
      );

      expect(page.getByRole("status").elements()).toHaveLength(0);
      expect(page.getByRole("alert").elements()).toHaveLength(0);

      const notice = page
        .getByRole("paragraph")
        .filter({ hasText: WARNING.trim() })
        .element();
      const ribbon = getComputedStyle(notice);

      expect(Number.parseFloat(ribbon.borderInlineStartWidth)).toBeGreaterThan(
        Number.parseFloat(ribbon.borderInlineEndWidth),
      );

      const link = page.getByRole(...named("link", "Restore this quest"));
      await tabForward();

      await expect.element(link).toHaveFocus();

      const look = getComputedStyle(link.element());

      expect(look.outlineStyle).not.toBe("none");
      expect((await boxOf(link)).height).toBeGreaterThanOrEqual(
        MINIMUM_TARGET_PX,
      );
      expect(boxOfNow(link).right).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
    });

    test("routine feedback keeps its live region mounted without an empty box", {
      tags: ["feedback-recovery"],
    }, async () => {
      const view = await render(<FormStatus />);
      const element = page.getByRole("status").element();

      const box = element.parentElement;
      requireTestCondition(box !== null, "The status has a box");

      expect(boxOfNow(box).height).toBeLessThanOrEqual(1);

      await view.rerender(<FormStatus>{SAVED}</FormStatus>);

      await expect.element(page.getByRole("status")).toHaveTextContent(SAVED);
      expect(page.getByRole("status").element()).toBe(element);
      expect(boxOfNow(box).height).toBeGreaterThan(1);
    });

    test("page errors stand apart while field errors stay beside the field", {
      tags: ["feedback-recovery"],
    }, async () => {
      await render(
        <>
          <Alert>{FAILED}</Alert>
          <TextField label={NAME} error={REQUIRED} />
        </>,
      );
      const errors = page.getByRole("alert");

      await expect
        .poll(() => errors.elements().map((error) => error.textContent))
        .toStrictEqual([FAILED, REQUIRED]);

      const notice = errors.filter({ hasText: FAILED });
      const fieldError = errors.filter({ hasText: REQUIRED });

      expect(
        Number.parseFloat(getComputedStyle(notice.element()).borderTopWidth),
      ).toBeGreaterThan(0);
      expect(
        Number.parseFloat(getComputedStyle(fieldError.element()).paddingTop),
      ).toBe(0);
    });
  },
);
