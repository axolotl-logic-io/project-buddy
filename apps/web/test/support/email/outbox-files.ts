// The emails the site under test sent, and the ones it chose not to send:
// with EMAIL_TRANSPORT "outbox" (scripts/test-env/suite-environment.ts),
// each is a JSON file in EMAIL_OUTBOX_DIR, which src/email/outbox.ts writes.
// For the system tests: test/system/outbox.ts waits on it, and some specs
// read it at once. One of the files that may use Node's file system
// (biome.jsonc).

import { watch as watchFile } from "node:fs";
import { appendFile, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { z } from "zod";
import { ENTRIES_LOG } from "@/email/outbox.ts";
import { readEmailOutboxDir } from "@/env.ts";

// Each entry's sequence is greater than every earlier entry's from the same
// process. Each test's addresses are its own, and one process, the system
// suite's server or a server test's worker, writes every entry to them.
const SEQUENCE = z.int().positive();

const OUTBOX_EMAIL = z.object({
  kind: z.literal("email"),
  sequence: SEQUENCE,
  from: z.string(),
  to: z.string(),
  subject: z.string(),
  text: z.string(),
  html: z.string(),
  sentAt: z.iso.datetime(),
});

// An email the site was asked for and didn't send (src/email/withheld-email.ts).
const WITHHELD_EMAIL = z.object({
  kind: z.literal("withheld"),
  sequence: SEQUENCE,
  to: z.string(),
  withheldAt: z.iso.datetime(),
});

const OUTBOX_ENTRY = z.discriminatedUnion("kind", [
  OUTBOX_EMAIL,
  WITHHELD_EMAIL,
]);

type OutboxEmail = z.infer<typeof OUTBOX_EMAIL>;
type OutboxEntry = z.infer<typeof OUTBOX_ENTRY>;

// An entry's file. src/email/outbox.ts writes each under another name first,
// and keeps the entries log beside them.

// What one read of the outbox found.
interface OutboxRead {
  // The entries whose files were whole.
  readonly entries: readonly OutboxEntry[];
  // How many entry files weren't whole yet, so must be read again.
  readonly unfinished: number;
}

// What a wait on the outbox waits for.
interface OutboxWait<Entry> {
  // The entries the wait is for, out of every whole entry in the outbox.
  readonly select: (entries: readonly OutboxEntry[]) => Entry[];
  // How many of them the wait is for.
  readonly count: number;
  // What they are, for the error if they don't come, such as "emails to
  // x@example.test".
  readonly description: string;
  // How long the wait may take before it fails. It never paces the wait.
  readonly deadlineMs: number;
}

// A watch on the outbox's entries log.
interface LogWatch {
  // Resolves with "change" the next time the log changes, or when the watch
  // fails or closes.
  readonly next: () => Promise<"change">;
  // Why the watch stopped, if it has.
  readonly failure: () => Error | undefined;
  readonly close: () => void;
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

// The file's text, or undefined if it is gone.
async function textOf(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (isMissing(error)) {
      return undefined;
    }
    throw error;
  }
}

// The JSON in text, or undefined if it isn't whole JSON yet.
function jsonIn(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

// The entry in the file, or undefined if the file isn't whole: gone, or
// still being written. src/email/outbox.ts renames each entry into place
// whole, so the site never leaves one half-written, but a reader doesn't
// rely on it. An entry that is whole JSON but not an entry fails the test.
async function entryIn(path: string): Promise<OutboxEntry | undefined> {
  const text = await textOf(path);
  if (text === undefined) {
    return undefined;
  }
  const json = jsonIn(text);
  if (json === undefined) {
    return undefined;
  }
  return OUTBOX_ENTRY.parse(json);
}

// Reads every entry file in the outbox, which has none until the site
// writes its first.
async function readOutbox(directory: string): Promise<OutboxRead> {
  const names = await readdir(directory).catch((error: unknown) => {
    if (isMissing(error)) {
      return [];
    }
    throw error;
  });
  const read = await Promise.all(
    names
      .filter((name) => name.endsWith(".json"))
      .map((name) => entryIn(join(directory, name))),
  );
  const entries = read.filter((entry) => entry !== undefined);
  return { entries, unfinished: read.length - entries.length };
}

// The entries to address, emails and withheld ones, oldest first.
function entriesTo(
  entries: readonly OutboxEntry[],
  address: string,
): OutboxEntry[] {
  return entries
    .filter((entry) => entry.to === address)
    .toSorted((first, second) => first.sequence - second.sequence);
}

// The emails to address, oldest first.
function emailsAmong(
  entries: readonly OutboxEntry[],
  address: string,
): OutboxEmail[] {
  return entriesTo(entries, address).filter((entry) => entry.kind === "email");
}

// The entries to address so far, emails and withheld ones, oldest first.
async function outboxEntriesTo(
  address: string,
  directory: string = readEmailOutboxDir(),
): Promise<OutboxEntry[]> {
  return entriesTo((await readOutbox(directory)).entries, address);
}

// The emails sent to address so far, oldest first.
async function emailsTo(
  address: string,
  directory: string = readEmailOutboxDir(),
): Promise<OutboxEmail[]> {
  return emailsAmong((await readOutbox(directory)).entries, address);
}

// Watches directory's entries log, which src/email/outbox.ts adds a line to
// after it puts each entry in place. This makes the folder and the log if
// the site hasn't yet.
//
// It watches the log, a file, and not the folder: macOS watches a folder
// through FSEvents, which starts on a thread of its own a moment after
// fs.watch returns, misses any change in between, and gives no sign when it
// has started. A file is watched through kqueue on macOS and inotify on
// Linux. Linux watches from the moment fs.watch returns; macOS from the
// event loop's next poll, after which Node runs the second setImmediate
// queued here. So once this resolves, the watch sees every later change.
//
// Each platform names and joins events in its own way, so the watch
// doesn't look at them: any event is a change.
async function watchEntriesLog(directory: string): Promise<LogWatch> {
  const log = join(directory, ENTRIES_LOG);
  const { ensureScratchDirectory } = await import("../scratch-directory.mts");
  ensureScratchDirectory(directory);
  await appendFile(log, "");
  let change = Promise.withResolvers<"change">();
  let failure: Error | undefined;
  function changed(): void {
    const woken = change;
    change = Promise.withResolvers();
    woken.resolve("change");
  }
  const watcher = watchFile(log, { persistent: false }, changed);
  watcher.on("error", (error) => {
    failure = error;
    changed();
  });
  await setImmediate();
  await setImmediate();
  return {
    next: () => change.promise,
    failure: () => failure,
    close: (): void => {
      watcher.close();
      failure ??= new Error(`The watch on ${log} was closed`);
      changed();
    },
  };
}

function deadlineError(wait: OutboxWait<unknown>, last: OutboxRead): Error {
  const found = wait.select(last.entries).length;
  return new Error(
    `Waited ${wait.deadlineMs.toString(10)} ms for ${wait.count.toString(10)} ${wait.description}, and the outbox held ${found.toString(10)}, with ${last.unfinished.toString(10)} entry files not yet whole`,
  );
}

// Reads the outbox until it holds the wait's entries, and again after each
// change to it, which it listens for before it reads, so none is missed.
async function settle<Entry>(
  wait: OutboxWait<Entry>,
  directory: string,
  log: LogWatch,
  deadline: Promise<"deadline">,
): Promise<Entry[]> {
  const failure = log.failure();
  if (failure !== undefined) {
    throw failure;
  }
  const next = log.next();
  const read = await readOutbox(directory);
  const selected = wait.select(read.entries);
  if (read.unfinished === 0 && selected.length === wait.count) {
    return selected;
  }
  if ((await Promise.race([next, deadline])) === "deadline") {
    throw deadlineError(wait, read);
  }
  return settle(wait, directory, log, deadline);
}

// Waits until the outbox holds count of the wait's entries, and every entry
// file in it is whole, and returns them, oldest first. It reads the outbox
// once its watch has started, so it finds an entry already written, and
// again after each change. It fails at the deadline, and stops watching
// however it ends.
async function waitForOutbox<Entry>(
  wait: OutboxWait<Entry>,
  directory: string = readEmailOutboxDir(),
): Promise<Entry[]> {
  const log = await watchEntriesLog(directory);
  const deadline = Promise.withResolvers<"deadline">();
  const timer = setTimeout(deadline.resolve, wait.deadlineMs, "deadline");
  try {
    return await settle(wait, directory, log, deadline.promise);
  } finally {
    clearTimeout(timer);
    log.close();
  }
}

export type { OutboxEmail, OutboxEntry, OutboxWait };
export { emailsAmong, emailsTo, entriesTo, outboxEntriesTo, waitForOutbox };
