import { ZOTERO_NOTE_ID, ZOTERO_REFERENCE_ID } from "@/zotero/zotero.ts";
import type {
  ZoteroReference,
  ZoteroReferenceNote,
} from "@/zotero/zotero-list-store.ts";

function reference(
  author: string,
  title: string,
  more: Partial<ZoteroReference> = {},
): ZoteroReference {
  return {
    id: ZOTERO_REFERENCE_ID.parse(crypto.randomUUID()),
    entry: [
      { text: `${author}. `, italic: false },
      { text: title, italic: true },
      { text: ". Example Press, 2020.", italic: false },
    ],
    href: `https://www.zotero.org/reader/items/${title.length}`,
    checked: false,
    pending: undefined,
    buried: false,
    notes: [],
    ...more,
  };
}

function note(
  text: string,
  more: Partial<ZoteroReferenceNote> = {},
): ZoteroReferenceNote {
  return {
    id: ZOTERO_NOTE_ID.parse(crypto.randomUUID()),
    text,
    waiting: false,
    editable: true,
    author: undefined,
    ...more,
  };
}

export { note, reference };
