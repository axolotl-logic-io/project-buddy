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

describe("signed in days", () => {
  afterEach(() => vi.useRealTimers());

  describe("use_case_days_signed_in", () => {
    test("reads and old account activity do not invent visiting history", async () => {
      const user = await testUser();
      await testData(user).quest();
      await signIn(user);
      await currentUser();
      await readSessionUser(user.id, user.sessionEpoch);

      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
        total: 0,
        trackedSince: null,
        lastDay: null,
      });
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
        total: 0,
        trackedSince: null,
        lastDay: null,
      });
    });

    test("the same session returns after UTC midnight, without gaining experience", async () => {
      expect.hasAssertions();

      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-01T23:59:59.999Z"));
      const user = await testUser();
      await signIn(user);

      await expect(
        writeExpiresRead(
          () => readSignedInDays(user.id),
          async () => {
            await expect(report()).resolves.toStrictEqual(
              addedOn("2026-11-01"),
            );
          },
        ),
      ).resolves.toBe(true);
      await expect(
        tagsExpiredBy(async () => {
          await expect(report()).resolves.toStrictEqual(KNOWN);
        }),
      ).resolves.toStrictEqual(new Set());

      vi.setSystemTime(new Date("2026-11-02T00:00:00.000Z"));

      await expect(report()).resolves.toStrictEqual(addedOn("2026-11-02"));
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
        total: 2,
        trackedSince: "2026-11-01",
        lastDay: "2026-11-02",
      });

      signOut();
      await signIn(user);

      await expect(report()).resolves.toStrictEqual(KNOWN);
      expect((await readExperience(user.id)).experience).toBe(0);
    });

    test("simultaneous reports across tabs and devices add one date", async () => {
      const user = await testUser();
      const now = new Date("2026-11-01T12:00:00Z");
      const reports = await Promise.all(
        Array.from({ length: 12 }, () => recordSignedInDay(user.id, now)),
      );

      expect(reports.filter(Boolean)).toHaveLength(1);
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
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
        await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
          total: 0,
          trackedSince: null,
          lastDay: null,
        });
        expect(errorLog).not.toHaveBeenCalled();
      } finally {
        errorLog.mockRestore();
      }
    });

    test("keeps UTC dates through DST repeats, date offsets, leap day and year boundaries", async () => {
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
        instants.map((instant) =>
          recordSignedInDay(user.id, new Date(instant)),
        ),
      );

      expect(added.filter(Boolean)).toHaveLength(DISTINCT_BOUNDARY_DATES);
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
        total: 8,
        trackedSince: "2024-02-28",
        lastDay: "2026-11-02",
      });
    });

    test("signed-out, lapsed and revoked sessions are answered as unrecorded and create no date", async () => {
      expect.hasAssertions();

      const user = await testUser();

      await expect(
        tagsExpiredBy(async () => {
          await expect(report()).resolves.toStrictEqual(UNRECORDED);
        }),
      ).resolves.toStrictEqual(new Set());

      await lapsed(user);

      await expect(report()).resolves.toStrictEqual(UNRECORDED);

      await signIn(user);
      await endEverySession(user.id);

      await expect(
        tagsExpiredBy(async () => {
          await expect(report()).resolves.toStrictEqual(UNRECORDED);
        }),
      ).resolves.toStrictEqual(new Set());
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
        total: 0,
        trackedSince: null,
        lastDay: null,
      });
    });

    test("another site cannot report a visit for the signed-in account", async () => {
      const user = await testUser();
      await signIn(user);

      await expect(report("https://elsewhere.example")).resolves.toBe(
        HTTP_STATUS.forbidden,
      );
      await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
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

      await expect(report()).resolves.toStrictEqual(addedOn("2026-11-01"));

      signOut();
      vi.setSystemTime(new Date("2026-11-02T12:00:00Z"));
      await signIn(second);

      await expect(report()).resolves.toStrictEqual(addedOn("2026-11-02"));
      await expect(readSignedInDays(first.id)).resolves.toStrictEqual({
        total: 1,
        trackedSince: "2026-11-01",
        lastDay: "2026-11-01",
      });
      await expect(readSignedInDays(second.id)).resolves.toStrictEqual({
        total: 1,
        trackedSince: "2026-11-02",
        lastDay: "2026-11-02",
      });
    });

    test("quest relationships never expose or change another account's total", async () => {
      expect.hasAssertions();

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
          await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
            total: 0,
            trackedSince: null,
            lastDay: null,
          });

          await recordSignedInDay(user.id, new Date("2026-11-02T12:00:00Z"));

          await expect(readSignedInDays(user.id)).resolves.toStrictEqual({
            total: 1,
            trackedSince: "2026-11-02",
            lastDay: "2026-11-02",
          });
        }),
      );

      await expect(readSignedInDays(owner.id)).resolves.toStrictEqual({
        total: 1,
        trackedSince: "2026-11-01",
        lastDay: "2026-11-01",
      });

      await deleteAccount(owner);

      await expect(readSignedInDays(owner.id)).resolves.toStrictEqual({
        total: 0,
        trackedSince: null,
        lastDay: null,
      });
      expect((await readSignedInDays(member.id)).total).toBe(1);
    });
  });
});
