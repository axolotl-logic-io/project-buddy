import { describe, expect, test } from "vitest";
import {
  NO_FILTERS,
  referencesInView,
  withReferenceChange,
} from "@/shared/presentation/zotero/reference-view.ts";
import { note, reference } from "../../support/zotero/reference-test-kit.ts";

describe("Zotero Collection list filters", () => {
  const checked = reference("Austen, Jane", "Emma", { checked: true });
  const waiting = reference("Baldwin, James", "Giovanni's Room", {
    pending: true,
    notes: [note("Pair with Beloved.", { waiting: true })],
  });
  const noted = reference("Carroll, Lewis", "Alice", {
    notes: [note("Tenniel plates.")],
  });
  const unchecked = reference("Dickens, Charles", "Bleak House");
  const all = [checked, waiting, noted, unchecked];

  test("unchecked or with notes keeps a reference marked with a note and hides one marked without one", () => {
    const filters = { ...NO_FILTERS, uncheckedOrNotes: true };

    expect(referencesInView(all, "", filters).inView).toStrictEqual([
      waiting,
      noted,
      unchecked,
    ]);

    const markedWithNote = withReferenceChange(all, {
      kind: "mark",
      id: noted.id,
      checked: true,
    });

    expect(
      referencesInView(markedWithNote, "", filters).inView.map(({ id }) => id),
    ).toStrictEqual([waiting.id, noted.id, unchecked.id]);

    const markedWithoutNote = withReferenceChange(markedWithNote, {
      kind: "mark",
      id: unchecked.id,
      checked: true,
    });

    expect(
      referencesInView(markedWithoutNote, "", filters).inView.map(
        ({ id }) => id,
      ),
    ).toStrictEqual([waiting.id, noted.id]);
  });

  test("adding Hide checked to Only with notes narrows the list to unchecked references with notes", () => {
    const withNotes = { ...NO_FILTERS, withNotes: true };

    expect(referencesInView(all, "", withNotes).inView).toStrictEqual([
      waiting,
      noted,
    ]);
    expect(
      referencesInView(all, "", { ...withNotes, hideChecked: true }).inView,
    ).toStrictEqual([noted]);
  });

  test("a waiting checkmark and note count when filters combine with a search", () => {
    expect(
      referencesInView(all, "Baldwin", {
        ...NO_FILTERS,
        withNotes: true,
      }),
    ).toStrictEqual({ searched: [waiting], inView: [waiting] });
    expect(
      referencesInView(all, "", {
        ...NO_FILTERS,
        hideChecked: true,
        withNotes: true,
        uncheckedOrNotes: true,
      }).inView,
    ).toStrictEqual([noted]);
  });
});
