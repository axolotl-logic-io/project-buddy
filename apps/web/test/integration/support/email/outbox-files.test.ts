// Waiting on a real outbox folder for the entries the site's email transport
// writes into it (src/server/infrastructure/email/outbox.ts).
import { appendFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  test as baseTest,
  describe,
  expect,
  type TestContext,
  vi,
} from "vitest";
import {
  ENTRIES_LOG,
  writeWithheldToOutbox,
} from "@/server/infrastructure/email/outbox.ts";
import {
  entriesTo,
  type OutboxEntry,
  type OutboxWait,
  outboxEntriesTo,
  waitForOutbox,
} from "../../../support/email/outbox-files.ts";
import { scratchDirectory } from "../../../support/scratch-directory.mts";

const ADDRESS = "waiting@example.test";
// Shorter than the test's own timeout, so a wait that never ends fails with
// its own error.
const DEADLINE_MS = 2000;

const test = baseTest.extend<{ directory: string }>({
  directory: async (
    { onTestFinished }: TestContext,
    use: (directory: string) => Promise<void>,
  ): Promise<void> => {
    const directory = scratchDirectory("outbox");
    onTestFinished(async () => {
      vi.useRealTimers();
      await rm(directory, { recursive: true, force: true });
    });
    await use(directory);
  },
});

// A wait for one entry to ADDRESS, and a promise that resolves once the wait
// has first read the outbox.
function oneEntryToAddress(): {
  wait: OutboxWait<OutboxEntry>;
  firstRead: Promise<void>;
} {
  const firstRead = Promise.withResolvers<void>();
  return {
    wait: {
      select: (entries: readonly OutboxEntry[]): OutboxEntry[] => {
        firstRead.resolve();
        return entriesTo(entries, ADDRESS);
      },
      count: 1,
      description: `outbox entries to ${ADDRESS}`,
      deadlineMs: DEADLINE_MS,
    },
    firstRead: firstRead.promise,
  };
}

describe("outbox files", () => {
  test("a wait finds an entry the site writes after the wait has read the outbox", async ({
    directory,
  }) => {
    const { wait, firstRead } = oneEntryToAddress();
    const waiting = waitForOutbox(wait, directory);
    await firstRead;

    await writeWithheldToOutbox(ADDRESS, directory);

    await expect(waiting).resolves.toMatchObject([
      { kind: "withheld", to: ADDRESS },
    ]);
  });

  test("a wait finds an entry the site wrote before the wait began", async ({
    directory,
  }) => {
    await writeWithheldToOutbox(ADDRESS, directory);

    await expect(
      waitForOutbox(oneEntryToAddress().wait, directory),
    ).resolves.toMatchObject([{ kind: "withheld", to: ADDRESS }]);
  });

  test("a wait reads a half-written entry again once its writer finishes it", async ({
    directory,
  }) => {
    const entry = JSON.stringify({
      kind: "withheld",
      sequence: 1,
      to: ADDRESS,
      withheldAt: new Date().toISOString(),
    });
    const path = join(directory, "slow-writer.json");
    await writeFile(path, entry.slice(0, entry.length / 2));

    await expect(outboxEntriesTo(ADDRESS, directory)).resolves.toStrictEqual(
      [],
    );

    const { wait, firstRead } = oneEntryToAddress();
    const waiting = waitForOutbox(wait, directory);
    await firstRead;

    await writeFile(path, entry);
    await appendFile(join(directory, ENTRIES_LOG), "slow-writer.json\n");

    await expect(waiting).resolves.toMatchObject([
      { kind: "withheld", to: ADDRESS },
    ]);
  });

  test("a wait fails at its deadline, naming what it waited for", async ({
    directory,
  }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { wait, firstRead } = oneEntryToAddress();
    const waiting = waitForOutbox(wait, directory);
    await firstRead;

    vi.advanceTimersByTime(DEADLINE_MS);

    await expect(waiting).rejects.toThrow(
      `Waited ${DEADLINE_MS} ms for 1 outbox entries to ${ADDRESS}, and the outbox held 0`,
    );
  });
});
