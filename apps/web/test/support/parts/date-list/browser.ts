import type { Locator } from "vitest/browser";

function dateMark(row: Locator): Element {
  // The visual wrapper holds the date's highlight and has no semantic role.
  const mark = row.element().querySelector(".date-mark");
  if (mark === null) {
    throw new Error("The date mark is missing");
  }
  return mark;
}

export { dateMark };
