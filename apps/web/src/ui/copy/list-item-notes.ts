import type { ListType } from "@/lists/list.ts";
import { NOTE_MAX } from "@/notes/plain-note.ts";
import { formatCount } from "./count.ts";
import { LISTS_COPY } from "./lists.ts";

const LIST_ITEM_NOTES_COPY = {
  heading: (type: ListType): string =>
    `Notes on this ${LISTS_COPY.listItemName(type)}`,
  empty: "No notes yet.",
  add: "Add a note",
  field: "Note",
  hint: `Start a new paragraph on each line. Up to ${formatCount(NOTE_MAX)} characters.`,
  save: "Save note",
  saving: "Saving note…",
  cancel: "Cancel",
  edit: "Edit",
  remove: "Remove",
  editFor: (position: number): string => `Edit note ${formatCount(position)}`,
  removeFor: (position: number): string =>
    `Remove note ${formatCount(position)}`,
  saved: "Note saved.",
  removed: "Note removed.",
  restored: "Note restored.",
  undo: "Undo",
  edited: "Edited",
  invalidText: `A note needs text and can’t be longer than ${formatCount(NOTE_MAX)} characters.`,
  changed: "This note has changed. Reopen it to edit the latest version.",
  missing: "This list item or note is no longer available.",
  failed: "The note change couldn’t be saved. Try again.",
};

export { LIST_ITEM_NOTES_COPY };
