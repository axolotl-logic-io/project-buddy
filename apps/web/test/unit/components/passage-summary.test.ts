// Each scroll's size in the quest Overview's All scrolls table
// (use_case_open_grimoire in use-cases/grimoires.md).

import { describe, expect, test } from "vitest";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { GRIMOIRE_ID } from "@/shared/domain/ids.ts";
import {
  PASSAGE_ID,
  type PassageId,
} from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { grimoirePath } from "@/shared/presentation/grimoires/grimoire-path.ts";
import {
  type PassageSummary,
  passageSize,
} from "@/shared/presentation/passages/passage-summary.ts";

const GRIMOIRE = GRIMOIRE_ID.parse("3f6c2a1e-8b4d-4c5e-9f0a-1b2c3d4e5f60");
const TASKS = PASSAGE_ID.parse("1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d");
const IDEAS = PASSAGE_ID.parse("2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e");
const QUOTES = PASSAGE_ID.parse("3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f");

function list(id: PassageId, name: string, type: Passage["type"]): Passage {
  return { id, position: 0, name, type, version: 0 };
}

function item(id: string, text: string, checkedOff = false): Spell {
  return {
    id: SPELL_ID.parse(id),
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

const QUOTES_FOLIO: PassageSummary = {
  list: list(QUOTES, "Quotes", "plain"),
  contents: [OPEN_QUOTE, OTHER_QUOTE],
  href: grimoirePath(GRIMOIRE, QUOTES),
};
const TASKS_FOLIO: PassageSummary = {
  list: list(TASKS, "Tasks", "task"),
  contents: [DONE_TASK],
  href: grimoirePath(GRIMOIRE, TASKS),
};
// The essay's words so far.
const ESSAY_WORDS = 44;
const ESSAY_FOLIO: PassageSummary = {
  list: list(IDEAS, "Last Bottle of Beer on the Wall", "essay"),
  contents: [],
  href: grimoirePath(GRIMOIRE, IDEAS),
  essay: { words: ESSAY_WORDS, paragraphs: 1, sections: ["Third places"] },
};

describe("use_case_open_grimoire: a list's size in the All lists table", () => {
  test("counts a list's items, and a task list's open tasks", () => {
    expect(passageSize(QUOTES_FOLIO, undefined)).toBe(
      GRIMOIRE_OVERVIEW_COPY.passageSize("plain", 2),
    );
    expect(passageSize(TASKS_FOLIO, undefined)).toBe(
      GRIMOIRE_OVERVIEW_COPY.passageSize("task", 0),
    );
  });

  test("counts an essay's words", () => {
    expect(passageSize(ESSAY_FOLIO, undefined)).toBe(
      ESSAY_COPY.words(ESSAY_WORDS),
    );
  });
});
