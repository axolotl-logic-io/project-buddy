// The end-to-end tests' email transport: each email, and each email the site
// chose not to send, becomes a JSON file in the outbox folder, which
// test/support/email/outbox-files.ts reads. One of the two files that may
// use Node's file system (biome.jsonc); only send-email.ts and
// withheld-email.ts write with it, and outbox-files.ts takes the entries
// log's name from it.

import { appendFile, mkdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Clock, systemNow } from "@/clock.ts";
import { type EmailMessage, emailSender } from "@/email/email-message.ts";

// The file in the outbox that names each entry once it is in place, one per
// line. The tests watch it to learn of each new entry
// (test/support/email/outbox-files.ts).
const ENTRIES_LOG = "entries.log";

// What an idempotency key may keep in a file name.
const UNSAFE_FILE_NAME_CHARACTERS = /[^\w.-]/gu;

// Where the process keeps the number of entries it has written, shared by
// every copy of this module its bundles load.
const ENTRIES_WRITTEN = Symbol.for(
  "project-buddy.email-outbox.entries-written",
);

// The next entry's sequence: one more than the last entry this process
// wrote, starting at 1.
function nextSequence(): number {
  const sequence = Number(Reflect.get(globalThis, ENTRIES_WRITTEN) ?? 0) + 1;
  Reflect.set(globalThis, ENTRIES_WRITTEN, sequence);
  return sequence;
}

// Writes entry to `<directory>/<fileName>`, whole or not at all: it is
// written to a temporary file of its own (`<fileName>.<uuid>.tmp`) and
// renamed into place, because the tests read the outbox while other tests'
// emails are being written, and a plain write shows them an empty or
// half-written file. Two writes under one name each rename their own file,
// so the last one wins. Once the entry is in place, its name is added to
// the entries log.
async function writeEntry(
  directory: string,
  fileName: string,
  entry: Readonly<Record<string, string | number>>,
): Promise<void> {
  const path = join(directory, fileName);
  const writingPath = `${path}.${crypto.randomUUID()}.tmp`;
  await mkdir(directory, { recursive: true });
  await writeFile(writingPath, JSON.stringify(entry));
  await rename(writingPath, path);
  await appendFile(join(directory, ENTRIES_LOG), `${fileName}\n`);
}

// Writes the message to `<directory>/<its idempotency key>.json`, as
// `{ kind: "email", sequence, from, to, subject, text, html, sentAt }`,
// sentAt in ISO 8601. Each entry's sequence is greater than every earlier
// entry's from this process, however close in time. A message sent again
// with the same key overwrites its file, so the outbox holds it once, as
// Resend sends it once.
export async function writeToOutbox(
  message: EmailMessage,
  directory: string,
  clock: Clock = systemNow,
): Promise<void> {
  await writeEntry(
    directory,
    `${message.idempotencyKey.replaceAll(UNSAFE_FILE_NAME_CHARACTERS, "-")}.json`,
    {
      kind: "email",
      sequence: nextSequence(),
      from: emailSender(),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      sentAt: clock().toISOString(),
    },
  );
}

// Writes a note that the site sent no email to `to` for a request it
// refused, as `{ kind: "withheld", sequence, to, withheldAt }` in a file of
// its own, `<directory>/withheld-<uuid>.json`.
export async function writeWithheldToOutbox(
  to: string,
  directory: string,
  clock: Clock = systemNow,
): Promise<void> {
  await writeEntry(directory, `withheld-${crypto.randomUUID()}.json`, {
    kind: "withheld",
    sequence: nextSequence(),
    to,
    withheldAt: clock().toISOString(),
  });
}

export { ENTRIES_LOG };
