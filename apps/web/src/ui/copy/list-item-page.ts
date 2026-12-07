import { formatCount } from "./count.ts";

const LIST_ITEM_PAGE_COPY = {
  link: (
    text: string,
    notes: number,
  ): { readonly label: string; readonly count?: string } => {
    if (notes > 0) {
      const count = LIST_ITEM_PAGE_COPY.noteCount(notes);
      return { label: `${text}, ${count} (Opens in a new tab)`, count };
    }
    return { label: `${text} (Opens in a new tab)` };
  },
  noteCount: (count: number): string => {
    if (count === 1) {
      return "1 note";
    }
    return `${formatCount(count)} notes`;
  },
  back: (list: string): string => `Back to ${list}`,
  unavailable: "These notes couldn’t be loaded.",
  tryAgain: "Try again",
  loading: "Loading notes…",
};

export { LIST_ITEM_PAGE_COPY };
