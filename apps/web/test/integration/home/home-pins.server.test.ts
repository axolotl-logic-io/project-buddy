// "use_case_home_pins" in use-cases/home.md, on the server: which Home
// sections the user pinned, in what order and rows. Nothing starts pinned.
// A change belongs to the user alone and expires what they read.

import { describe, expect, test } from "vitest";
import { changeHomePinAction } from "@/actions/home/home-pin-actions.ts";
import { readHomePins } from "@/server/reads/home/home-pin-reads.ts";
import { changeHomePins } from "@/server/writes/home/home-pin-writes.ts";
import { pinRows } from "@/shared/domain/passages/passage-pin-layout.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import { twoUsers } from "../test-database/two-users-test-kit.ts";

describe("use_case_home_pins", () => {
  test("nothing starts pinned", async () => {
    const { her } = await twoUsers();

    await expect(readHomePins(her.id)).resolves.toStrictEqual([]);
  });

  test("pins, unpins and moves only the user's own sections", async () => {
    const { her, other } = await twoUsers();
    function read(): ReturnType<typeof readHomePins> {
      return readHomePins(her.id);
    }

    await expect(
      writeExpiresRead(read, () =>
        changeHomePinAction({ kind: "pin", id: "vitals", pinned: true }),
      ),
    ).resolves.toBe(true);
    await expect(
      changeHomePinAction({ kind: "pin", id: "activities", pinned: true }),
    ).resolves.toStrictEqual({ ok: true });
    await expect(
      changeHomePins(her.id, { kind: "pin", id: "vitals", pinned: true }),
    ).resolves.toBe("unchanged");
    await expect(
      changeHomePinAction({ kind: "pin", id: "vitals", pinned: false }),
    ).resolves.toStrictEqual({ ok: true });
    await expect(
      changeHomePinAction({ kind: "pin", id: "coming-up", pinned: true }),
    ).resolves.toStrictEqual({ ok: true });
    await expect(
      changeHomePinAction({
        kind: "move",
        id: "coming-up",
        target: "activities",
        edge: "above",
      }),
    ).resolves.toStrictEqual({ ok: true });

    expect(pinRows(await read())).toStrictEqual([
      ["coming-up"],
      ["activities"],
    ]);
    await expect(readHomePins(other.id)).resolves.toStrictEqual([]);
  });

  test("refuses a section Home doesn't have, and an edge with no target", async () => {
    const { her } = await twoUsers();

    await expect(
      changeHomePinAction({ kind: "pin", id: "yearly", pinned: true }),
    ).resolves.toStrictEqual({ ok: false });
    await expect(
      changeHomePinAction({ kind: "move", id: "daily", edge: "left" }),
    ).resolves.toStrictEqual({ ok: false });
    await expect(readHomePins(her.id)).resolves.toStrictEqual([]);
  });
});
