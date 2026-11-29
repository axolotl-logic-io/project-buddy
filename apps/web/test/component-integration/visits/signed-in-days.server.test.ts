import { afterEach, describe, expect, test, vi } from "vitest";
import { endEverySession, readSessionUser } from "@/accounts/users-store.ts";
import { currentUser } from "@/auth/current-user.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import {
  readSignedInDays,
  recordSignedInDay,
} from "@/visits/signed-in-days-store.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { testData } from "../../support/test-database/data-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";
import {
  tagsExpiredBy,
  writeExpiresRead,
} from "../test-database/read-cache-test-kit.ts";
import { lapsed, signIn, signOut } from "../test-database/session-test-kit.ts";
import { deleteAccount } from "../test-database/two-users-test-kit.ts";
import { addedOn, KNOWN, report, UNRECORDED } from "./visit-report-test-kit.ts";

const DISTINCT_BOUNDARY_DATES = 8;

afterEach(() => vi.useRealTimers());

describe("use_case_days_signed_in", () => {
  test("reads and old account activity do not invent visiting history", async () => {
    const user = await testUser();
    await testData(user).quest();
    await signIn(user);
    await currentUser();
    await readSessionUser(user.id, user.sessionEpoch);
    expect(await readSignedInDays(user.id)).toEqual({
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
    expect(await readSignedInDays(user.id)).toEqual({
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
  });

  test("the same session returns after UTC midnight, without gaining experience", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-01T23:59:59.999Z"));
    const user = await testUser();
    await signIn(user);
    expect(
      await writeExpiresRead(
        () => readSignedInDays(user.id),
        async () => expect(await report()).toEqual(addedOn("2026-11-01")),
      ),
    ).toBe(true);
    expect(
      await tagsExpiredBy(async () => expect(await report()).toEqual(KNOWN)),
    ).toEqual(new Set());
    vi.setSystemTime(new Date("2026-11-02T00:00:00.000Z"));
    expect(await report()).toEqual(addedOn("2026-11-02"));
    expect(await readSignedInDays(user.id)).toEqual({
      total: 2,
      trackedSince: "2026-11-01",
      lastDay: "2026-11-02",
    });
    signOut();
    await signIn(user);
    expect(await report()).toEqual(KNOWN);
    expect((await readExperience(user.id)).experience).toBe(0);
  });

  test("simultaneous reports across tabs and devices add one date", async () => {
    const user = await testUser();
    const now = new Date("2026-11-01T12:00:00Z");
    const reports = await Promise.all(
      Array.from({ length: 12 }, () => recordSignedInDay(user.id, now)),
    );
    expect(reports.filter(Boolean)).toHaveLength(1);
    expect(await readSignedInDays(user.id)).toEqual({
      total: 1,
      trackedSince: "2026-11-01",
      lastDay: "2026-11-01",
    });
  });

  test("a visit already in flight adds no date after the account is deleted", async () => {
    const user = await testUser();
    await deleteAccount(user);

    const errorLog = spyOnErrorLog();
    try {
      await expect(
        recordSignedInDay(user.id, new Date("2026-11-01T12:00:00Z")),
      ).resolves.toBe(false);
      expect(await readSignedInDays(user.id)).toEqual({
        total: 0,
        trackedSince: null,
        lastDay: null,
      });
      expect(errorLog).not.toHaveBeenCalled();
    } finally {
      errorLog.mockRestore();
    }
  });

  test("UTC dates survive DST repeats, offset dates, leap day and year boundaries", async () => {
    const user = await testUser();
    const instants = [
      "2024-02-28T23:59:59.999Z",
      "2024-02-29T00:00:00Z",
      "2024-02-29T23:59:59.999Z",
      "2024-03-01T00:00:00Z",
      "2024-12-31T23:59:59.999Z",
      "2025-01-01T00:00:00Z",
      "2026-03-08T01:59:59-05:00",
      "2026-03-08T03:00:00-04:00",
      "2026-11-01T01:30:00-04:00",
      "2026-11-01T01:30:00-05:00",
      "2026-11-02T08:59:59+09:00",
      "2026-11-01T19:00:00-05:00",
    ];
    const added = await Promise.all(
      instants.map((instant) => recordSignedInDay(user.id, new Date(instant))),
    );
    expect(added.filter(Boolean)).toHaveLength(DISTINCT_BOUNDARY_DATES);
    expect(await readSignedInDays(user.id)).toEqual({
      total: 8,
      trackedSince: "2024-02-28",
      lastDay: "2026-11-02",
    });
  });

  test("signed-out, lapsed and revoked sessions are answered as unrecorded and create no date", async () => {
    const user = await testUser();
    expect(
      await tagsExpiredBy(async () =>
        expect(await report()).toEqual(UNRECORDED),
      ),
    ).toEqual(new Set());
    await lapsed(user);
    expect(await report()).toEqual(UNRECORDED);
    await signIn(user);
    await endEverySession(user.id);
    expect(
      await tagsExpiredBy(async () =>
        expect(await report()).toEqual(UNRECORDED),
      ),
    ).toEqual(new Set());
    expect(await readSignedInDays(user.id)).toEqual({
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
  });

  test("another site cannot report a visit for the signed-in account", async () => {
    const user = await testUser();
    await signIn(user);
    expect(await report("https://elsewhere.example")).toBe(
      HTTP_STATUS.forbidden,
    );
    expect(await readSignedInDays(user.id)).toEqual({
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
  });

  test("changing signed-in accounts records only the current account and keeps prior totals", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
    const [first, second] = await Promise.all([testUser(), testUser()]);
    await signIn(first);
    expect(await report()).toEqual(addedOn("2026-11-01"));
    signOut();
    vi.setSystemTime(new Date("2026-11-02T12:00:00Z"));
    await signIn(second);
    expect(await report()).toEqual(addedOn("2026-11-02"));
    expect(await readSignedInDays(first.id)).toEqual({
      total: 1,
      trackedSince: "2026-11-01",
      lastDay: "2026-11-01",
    });
    expect(await readSignedInDays(second.id)).toEqual({
      total: 1,
      trackedSince: "2026-11-02",
      lastDay: "2026-11-02",
    });
  });

  test("quest relationships never expose or change another account's total", async () => {
    const [owner, member, invitee, removed, stranger] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await testData(owner).quest();
    await addMember(owner, quest.id, member);
    await addInvitee(owner, quest.id, invitee);
    await addRemovedMember(owner, quest.id, removed);
    await recordSignedInDay(owner.id, new Date("2026-11-01T12:00:00Z"));
    await Promise.all(
      [member, invitee, removed, stranger].map(async (user) => {
        expect(await readSignedInDays(user.id)).toEqual({
          total: 0,
          trackedSince: null,
          lastDay: null,
        });
        await recordSignedInDay(user.id, new Date("2026-11-02T12:00:00Z"));
        expect(await readSignedInDays(user.id)).toEqual({
          total: 1,
          trackedSince: "2026-11-02",
          lastDay: "2026-11-02",
        });
      }),
    );
    expect(await readSignedInDays(owner.id)).toEqual({
      total: 1,
      trackedSince: "2026-11-01",
      lastDay: "2026-11-01",
    });
    await deleteAccount(owner);
    expect(await readSignedInDays(owner.id)).toEqual({
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
    expect((await readSignedInDays(member.id)).total).toBe(1);
  });
});
