import { z } from "zod";
import type { ListId } from "./list.ts";

const PIN_EDGE = z.enum(["above", "below", "left", "right"]);

type PinEdge = z.infer<typeof PIN_EDGE>;

interface ListPin {
  readonly id: ListId;
  // Explicit rows share a number. Unarranged pins use consecutive pairs.
  readonly row: number | null;
}

type PinChange =
  | { readonly kind: "pin"; readonly id: ListId; readonly pinned: boolean }
  | {
      readonly kind: "move";
      readonly id: ListId;
      readonly target: ListId | undefined;
      readonly edge?: PinEdge | undefined;
    };

function pinRows(pins: readonly ListPin[]): ListId[][] {
  const rows: ListId[][] = [];
  let previousRow: number | null = null;
  for (const { id, row } of pins) {
    const last = rows.at(-1);
    if (last?.length === 1 && row === previousRow) {
      last.push(id);
    } else {
      rows.push([id]);
    }
    previousRow = row;
  }
  return rows;
}

// Moves a pin to a row above or below its target, or pairs it with the
// target. When the target already has a neighbor, that neighbor keeps
// its side of the new pair in reading order, in a row of its own.
function tilePin(
  pins: readonly ListPin[],
  id: ListId,
  target: ListId,
  edge: PinEdge,
): readonly ListPin[] {
  const rows = pinRows(pins)
    .map((row) => row.filter((pin) => pin !== id))
    .filter((row) => row.length > 0);
  const at = rows.findIndex((row) => row.includes(target));
  const targetRow = rows[at];
  if (targetRow === undefined) {
    return pins;
  }
  if (edge === "above") {
    rows.splice(at, 0, [id]);
  } else if (edge === "below") {
    rows.splice(at + 1, 0, [id]);
  } else {
    const index = targetRow.indexOf(target);
    const pair = [target, id];
    if (edge === "left") {
      pair.reverse();
    }
    const replacement = [
      targetRow.slice(0, index),
      pair,
      targetRow.slice(index + 1),
    ];
    rows.splice(at, 1, ...replacement.filter((row) => row.length > 0));
  }
  return rows.flatMap((ids, row) => ids.map((pin) => ({ id: pin, row })));
}

// Applies the same layout change on Overview and during the save.
function withPinChange(
  pins: readonly ListPin[],
  change: PinChange,
): readonly ListPin[] {
  const from = pins.findIndex(({ id }) => id === change.id);
  if (change.kind === "pin") {
    if (from >= 0 === change.pinned) {
      return pins;
    }
    if (change.pinned) {
      return [...pins, { id: change.id, row: null }];
    }
    return pins.filter(({ id }) => id !== change.id);
  }
  if (from < 0 || change.id === change.target) {
    return pins;
  }
  if (change.edge !== undefined && change.target !== undefined) {
    return tilePin(pins, change.id, change.target, change.edge);
  }
  const order = pins.map(({ id }) => id).filter((id) => id !== change.id);
  let to = order.length;
  if (change.target !== undefined) {
    to = order.indexOf(change.target);
    if (to < 0) {
      return pins;
    }
  }
  if (from === to) {
    return pins;
  }
  order.splice(to, 0, change.id);
  return order.map((id, index) => ({ id, row: pins[index]?.row ?? null }));
}

export type { ListPin, PinEdge };
export { PIN_EDGE, pinRows, withPinChange };
