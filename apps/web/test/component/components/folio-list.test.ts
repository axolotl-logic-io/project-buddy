// What a quest's Overview reads from its lists (use-cases/quests.md,
// use_case_pin_lists and use_case_open_quest): the pinned order after a
// change not yet saved, and the list items of each list, pinned or not,
// that hold the add box's search.

import { describe, expect, test } from "vitest";
import {
  type FolioList,
  folioMatches,
  withPinChange,
} from "@/components/folio-list.ts";
import { QUEST_ID } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { listPath } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";

const QUEST = QUEST_ID.parse("3f6c2a1e-8b4d-4c5e-9f0a-1b2c3d4e5f60");
const TASKS = LIST_ID.parse("1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d");
const IDEAS = LIST_ID.parse("2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e");
const QUOTES = LIST_ID.parse("3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f");
const DATES = LIST_ID.parse("4d5e6f7a-8b9c-4d0e-9f2a-3b4c5d6e7f80");

function list(id: ListId, name: string, type: List["type"]): List {
  return { id, position: 0, name, type, version: 0 };
}

function item(id: string, text: string, checkedOff = false): ListItem {
  return {
    id: LIST_ITEM_ID.parse(id),
    text,
    taskNumber: null,
    checkedOff,
    recurring: false,
    day: null,
    cadence: "daily",
    createdAt: new Date("2026-11-20T09:00:00Z"),
  };
}

const OPEN_QUOTE = item(
  "5e6f7a8b-9c0d-4e1f-8a3b-4c5d6e7f8091",
  "“Third places are the heart of a community.”",
);
const DONE_TASK = item(
  "6f7a8b9c-0d1e-4f2a-9b4c-5d6e7f8091a2",
  "Find the Oldenburg quote",
  true,
);
const OTHER_QUOTE = item(
  "7a8b9c0d-1e2f-4a3b-8c5d-6e7f8091a2b3",
  "“Bowling alone.”",
);

const QUOTES_FOLIO: FolioList = {
  list: list(QUOTES, "Quotes", "plain"),
  contents: [OPEN_QUOTE, OTHER_QUOTE],
  href: listPath({ questId: QUEST, listId: QUOTES }),
};
const TASKS_FOLIO: FolioList = {
  list: list(TASKS, "Tasks", "task"),
  contents: [DONE_TASK],
  href: listPath({ questId: QUEST, listId: TASKS }),
};
const ESSAY_FOLIO: FolioList = {
  list: list(IDEAS, "Last Bottle of Beer on the Wall", "essay"),
  contents: [],
  href: listPath({ questId: QUEST, listId: IDEAS }),
  essay: { words: 44, paragraphs: 1, topics: ["Third places"] },
};

describe("use_case_pin_lists: the pinned order before the server replies", () => {
  test("pins a list after the others", () => {
    expect(
      withPinChange([TASKS, IDEAS], { kind: "pin", id: QUOTES, pinned: true }),
    ).toStrictEqual([TASKS, IDEAS, QUOTES]);
  });

  test("unpins a list and closes its gap", () => {
    expect(
      withPinChange([TASKS, IDEAS, QUOTES], {
        kind: "pin",
        id: IDEAS,
        pinned: false,
      }),
    ).toStrictEqual([TASKS, QUOTES]);
  });

  test("leaves the order as it is when the list is already pinned or unpinned", () => {
    const pins = [TASKS, IDEAS];

    expect(withPinChange(pins, { kind: "pin", id: IDEAS, pinned: true })).toBe(
      pins,
    );
    expect(
      withPinChange(pins, { kind: "pin", id: QUOTES, pinned: false }),
    ).toBe(pins);
  });

  test("moves a pinned list to just before another", () => {
    expect(
      withPinChange([TASKS, IDEAS, QUOTES], {
        kind: "move",
        id: QUOTES,
        before: TASKS,
      }),
    ).toStrictEqual([QUOTES, TASKS, IDEAS]);
  });

  test("moves a pinned list to the end when there is none after it", () => {
    expect(
      withPinChange([TASKS, IDEAS, QUOTES], {
        kind: "move",
        id: TASKS,
        before: undefined,
      }),
    ).toStrictEqual([IDEAS, QUOTES, TASKS]);
  });

  test("won't move a list that isn't pinned, or before one that isn't", () => {
    const pins = [TASKS, IDEAS];

    expect(
      withPinChange(pins, { kind: "move", id: QUOTES, before: TASKS }),
    ).toBe(pins);
    expect(
      withPinChange(pins, { kind: "move", id: TASKS, before: DATES }),
    ).toBe(pins);
  });
});

describe("use_case_open_quest: what of a list holds the add box's search", () => {
  test("finds every list item that holds it, ignoring case, each linked to its page", () => {
    expect(folioMatches(QUEST, QUOTES_FOLIO, "ALONE")).toStrictEqual([
      {
        id: OTHER_QUOTE.id,
        text: OTHER_QUOTE.text,
        href: listPath({
          questId: QUEST,
          listId: QUOTES,
          itemId: OTHER_QUOTE.id,
        }),
      },
    ]);
  });

  test("finds checked-off tasks too", () => {
    expect(
      folioMatches(QUEST, TASKS_FOLIO, "oldenburg").map(({ id }) => id),
    ).toStrictEqual([DONE_TASK.id]);
  });

  test("finds nothing without a search, in the list's name, or in an essay", () => {
    expect(folioMatches(QUEST, QUOTES_FOLIO, "Quotes")).toStrictEqual([]);
    expect(folioMatches(QUEST, QUOTES_FOLIO, "")).toStrictEqual([]);
    expect(folioMatches(QUEST, ESSAY_FOLIO, "Third")).toStrictEqual([]);
  });
});
