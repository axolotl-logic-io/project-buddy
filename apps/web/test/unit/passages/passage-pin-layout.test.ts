import { describe, expect, test } from "vitest";
import {
  PASSAGE_ID,
  type PassageId,
} from "@/shared/domain/passages/passage.ts";
import {
  type PassagePin,
  pinRows,
  withPinChange,
} from "@/shared/domain/passages/passage-pin-layout.ts";

const TASKS = PASSAGE_ID.parse("1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d");
const IDEAS = PASSAGE_ID.parse("2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e");
const QUOTES = PASSAGE_ID.parse("3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f");
const DATES = PASSAGE_ID.parse("4d5e6f7a-8b9c-4d0e-9f2a-3b4c5d6e7f80");

function pins(...ids: readonly PassageId[]): PassagePin[] {
  return ids.map((id) => ({ id, row: null }));
}

describe("use_case_pin_passages: the pinned order before the server replies", () => {
  test("pins a list after the others", () => {
    expect(
      withPinChange(pins(TASKS, IDEAS), {
        kind: "pin",
        id: QUOTES,
        pinned: true,
      }),
    ).toStrictEqual(pins(TASKS, IDEAS, QUOTES));
  });

  test("unpins a list and closes its gap", () => {
    expect(
      withPinChange(pins(TASKS, IDEAS, QUOTES), {
        kind: "pin",
        id: IDEAS,
        pinned: false,
      }),
    ).toStrictEqual(pins(TASKS, QUOTES));
  });

  test("leaves the order as it is when the list is already pinned or unpinned", () => {
    const saved = pins(TASKS, IDEAS);

    expect(withPinChange(saved, { kind: "pin", id: IDEAS, pinned: true })).toBe(
      saved,
    );
    expect(
      withPinChange(saved, { kind: "pin", id: QUOTES, pinned: false }),
    ).toBe(saved);
  });

  test("moves a pinned list to just before another", () => {
    expect(
      withPinChange(pins(TASKS, IDEAS, QUOTES), {
        kind: "move",
        id: QUOTES,
        target: TASKS,
      }),
    ).toStrictEqual(pins(QUOTES, TASKS, IDEAS));
  });

  test("moves a pinned list to the end when there is none after it", () => {
    expect(
      withPinChange(pins(TASKS, IDEAS, QUOTES), {
        kind: "move",
        id: TASKS,
        target: undefined,
      }),
    ).toStrictEqual(pins(IDEAS, QUOTES, TASKS));
  });

  test("won't move a list that isn't pinned, or before one that isn't", () => {
    const saved = pins(TASKS, IDEAS);

    expect(
      withPinChange(saved, { kind: "move", id: QUOTES, target: TASKS }),
    ).toBe(saved);
    expect(
      withPinChange(saved, { kind: "move", id: TASKS, target: DATES }),
    ).toBe(saved);
  });
});

describe("use_case_pin_passages: tile placements", () => {
  test.each([
    { edge: "above", rows: [[QUOTES], [TASKS, IDEAS], [DATES]] },
    { edge: "below", rows: [[TASKS, IDEAS], [QUOTES], [DATES]] },
    { edge: "left", rows: [[QUOTES, TASKS], [IDEAS], [DATES]] },
    { edge: "right", rows: [[TASKS, QUOTES], [IDEAS], [DATES]] },
  ] satisfies readonly {
    readonly edge: import("@/shared/domain/passages/passage-pin-layout.ts").PinEdge;
    readonly rows: readonly (readonly PassageId[])[];
  }[])("places a scroll $edge its target", ({ edge, rows }) => {
    const arranged = withPinChange(pins(TASKS, IDEAS, QUOTES, DATES), {
      kind: "move",
      id: QUOTES,
      target: TASKS,
      edge,
    });

    expect(pinRows(arranged)).toStrictEqual(rows);
  });
});
