import { z } from "zod";

const NEWLINE = /\r\n?|[\u2028\u2029]/gu;
const BLANK_LINES = /\n{3,}/gu;
const TRAILING_SPACE = /[ \t]+\n/gu;

const NOTE_MAX = 4000;

type NoteSaveResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

// A note has one paragraph per line, with room for a blank line between them.
function tidyNote(text: string): string {
  return text
    .replace(NEWLINE, "\n")
    .replace(TRAILING_SPACE, "\n")
    .replace(BLANK_LINES, "\n\n")
    .trim();
}

const NOTE_TEXT = z
  .string()
  .transform(tidyNote)
  .pipe(z.string().min(1).max(NOTE_MAX));

export type { NoteSaveResult };
export { NOTE_MAX, NOTE_TEXT, tidyNote };
