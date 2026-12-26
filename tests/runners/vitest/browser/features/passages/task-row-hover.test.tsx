import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { type Locator, page } from "vitest/browser";
import { renderInSite } from "#tests/runners/vitest/browser/shared/render-in-site-test-kit.tsx";
import { reduceMotion } from "#tests/runners/vitest/browser/shared/stable/browser.ts";
import {
  sampleGrimoireId,
  samplePassageId,
  sampleTaskId,
} from "#tests/runners/vitest/shared/id-test-kit.ts";
import { samplePassage, sampleTask } from "#tests/shared/passage-test-kit.ts";
import { t } from "#tests/shared/site-text.ts";
import { containing, named } from "#tests/shared/stable/named.ts";
import { CompactTaskRow } from "@/client/features/passages/compact-task-row.tsx";
import { TaskRow } from "@/client/features/passages/task-row.tsx";
import { StreakSquare } from "@/client/features/streaks/streak-square.tsx";

const PASSAGE = samplePassage({ id: samplePassageId(), name: "Tasks" });
const TASK = sampleTask({ id: sampleTaskId(), text: "Renew the passport" });
const DETAIL = "Travel";
const SHARED = { task: TASK, passage: PASSAGE, busy: false } as const;

function didSave(): Promise<boolean> {
  return Promise.resolve(true);
}

function row(detail?: ReactNode): ReactNode {
  return (
    <TaskRow
      {...SHARED}
      layout="rows"
      match=""
      detail={detail}
      onSave={didSave}
      onOpen={vi.fn<() => void>()}
    />
  );
}

function title(): Locator {
  return page.getByRole(
    ...named(
      "button",
      t("taskEdit.edit", {
        label: t("taskWords.editTask"),
        text: TASK.text,
      }),
    ),
  );
}

function checkbox(): Locator {
  return page.getByRole("checkbox");
}

function backgrounds(): Readonly<Record<"row" | "title", string>> {
  const button = title().element();
  return {
    row: getComputedStyle(page.getByRole("listitem").element()).backgroundColor,
    title: [
      getComputedStyle(button).backgroundColor,
      getComputedStyle(button, "::after").backgroundColor,
    ].join(" "),
  };
}

function boxBorder(control: Locator): string {
  const box = control.element().parentElement?.querySelector("span");
  if (box === null || box === undefined) {
    throw new Error("The control has no box");
  }
  return getComputedStyle(box).borderColor;
}

describe("hovering a task row", () => {
  test.for([
    { name: "a passage", shown: row() },
    { name: "the Inbox", shown: row(DETAIL) },
    {
      name: "a grimoire card",
      shown: (
        <CompactTaskRow
          {...SHARED}
          showNumber={false}
          card={undefined}
          onSave={didSave}
          onEdit={vi.fn<() => void>()}
        />
      ),
    },
  ])(
    "in $name, only the title or the checkbox under the pointer changes",
    async ({ shown }) => {
      await reduceMotion();
      await renderInSite(<ul>{shown}</ul>);
      const before = backgrounds();
      const border = boxBorder(checkbox());

      await title().hover();

      expect(backgrounds().title).not.toBe(before.title);
      expect(backgrounds().row).toBe(before.row);
      expect(boxBorder(checkbox())).toBe(border);

      await checkbox().hover();

      expect(backgrounds()).toStrictEqual(before);
      expect(boxBorder(checkbox())).not.toBe(border);
    },
  );

  test("a square of a streak changes its border", async () => {
    await reduceMotion();
    await renderInSite(
      <table>
        <tbody>
          <tr>
            <StreakSquare
              grimoireId={sampleGrimoireId()}
              number={1}
              text={TASK.text}
              cadence="daily"
              date="2026-04-12"
              mark="missed"
              current={false}
              onMark={vi.fn<() => void>()}
            />
          </tr>
        </tbody>
      </table>,
    );
    const square = page.getByRole(...named("button", containing(TASK.text)));
    const before = boxBorder(square);

    await square.hover();

    expect(boxBorder(square)).not.toBe(before);
  });
});
