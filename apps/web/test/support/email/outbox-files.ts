// The emails the site under test sent, and the ones it chose not to send:
// with EMAIL_TRANSPORT "outbox" (scripts/test-env/suite-environment.ts),
// each is a JSON file in EMAIL_OUTBOX_DIR, which src/email/outbox.ts writes.
// For the end-to-end tests (test/system/outbox.ts) and the server tests. One
// of the files that may use Node's file system (biome.jsonc).

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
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

// An entry's file; any other name is one src/email/outbox.ts is still writing.
const ENTRY_FILE = /\.json$/u;

// Every entry in the outbox, or none if the site has written none yet.
async function everyEntry(): Promise<OutboxEntry[]> {
  const directory = readEmailOutboxDir();
  const names = await readdir(directory).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  });
  return Promise.all(
    names
      .filter((name) => ENTRY_FILE.test(name))
      .map(async (name) =>
        OUTBOX_ENTRY.parse(
          JSON.parse(await readFile(join(directory, name), "utf8")),
        ),
      ),
  );
}

// The entries to address so far, emails and withheld ones, oldest first.
async function outboxEntriesTo(address: string): Promise<OutboxEntry[]> {
  const entries = await everyEntry();
  return entries
    .filter((entry) => entry.to === address)
    .toSorted((first, second) => first.sequence - second.sequence);
}

// The emails sent to address so far, oldest first.
async function emailsTo(address: string): Promise<OutboxEmail[]> {
  const entries = await outboxEntriesTo(address);
  return entries.filter((entry) => entry.kind === "email");
}

export type { OutboxEmail, OutboxEntry };
export { emailsTo, outboxEntriesTo };
