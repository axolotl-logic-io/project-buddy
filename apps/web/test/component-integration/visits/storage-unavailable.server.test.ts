// "use_case_days_signed_in" with the database unreachable: a page's visit
// report is answered as unrecorded, an outcome the page expects, so the
// browser logs no failed request and the next event reports again.

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";
import { spyOnErrorLog } from "../errors/error-log-spy.ts";
import { signIn } from "../test-database/session-test-kit.ts";
import {
  restoreStorage,
  stubStorageDown,
  unstoredUser,
} from "../test-database/storage-down-test-kit.ts";
import { report, UNRECORDED } from "./visit-report-test-kit.ts";

describe("storage unavailability", () => {
  beforeAll(() => {
    stubStorageDown();
  });

  // Failures are logged; the test reads what the route answered instead.
  beforeEach(() => {
    spyOnErrorLog();
  });

  afterAll(() => {
    restoreStorage();
  });

  describe("use_case_days_signed_in", () => {
    test("with storage down, a visit report is answered as unrecorded", async () => {
      await signIn(unstoredUser());

      await expect(report()).resolves.toStrictEqual(UNRECORDED);
    });
  });
});
