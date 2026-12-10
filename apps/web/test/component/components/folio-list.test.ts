// Each scroll's size in the quest Overview's All scrolls table
// (use_case_open_quest in use-cases/quests.md).

import { describe, expect, test } from "vitest";
import { type FolioList, folioSize } from "@/components/folio-list.ts";
import { QUEST_ID } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { LIST_ITEM_ID } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import { listPath } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const QUEST = QUEST_ID.parse("3f6c2a1e-8b4d-4c5e-9f0a-1b2c3d4e5f60");
const TASKS = LIST_ID.parse("1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d");
const IDEAS = LIST_ID.parse("2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e");
const QUOTES = LIST_ID.parse("3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f");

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
// The essay's words so far.
const ESSAY_WORDS = 44;
const ESSAY_FOLIO: FolioList = {
  list: list(IDEAS, "Last Bottle of Beer on the Wall", "essay"),
  contents: [],
  href: listPath({ questId: QUEST, listId: IDEAS }),
  essay: { words: ESSAY_WORDS, paragraphs: 1, topics: ["Third places"] },
};

describe("use_case_open_quest: a list's size in the All lists table", () => {
  test("counts a list's items, and a task list's open tasks", () => {
    expect(folioSize(QUOTES_FOLIO, undefined)).toBe(
      QUEST_OVERVIEW_COPY.listSize("plain", { total: 2, open: 2 }),
    );
    expect(folioSize(TASKS_FOLIO, undefined)).toBe(
      QUEST_OVERVIEW_COPY.listSize("task", { total: 1, open: 0 }),
    );
  });

  test("counts an essay's words", () => {
    expect(folioSize(ESSAY_FOLIO, undefined)).toBe(
      ESSAY_COPY.words(ESSAY_WORDS),
    );
  });
});
