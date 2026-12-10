import type { ListType } from "@/lists/list.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "./cadence.ts";
import { formatCount } from "./count.ts";
import { LISTS_COPY } from "./lists.ts";

// A scroll’s search field and feedback on adding and finding imprints.
const LIST_PAGE_COPY = {
  search: (type: ListType): string =>
    `Search or add ${LISTS_COPY.itemWithArticle(type)}`,
  searchIn: (type: ListType, list: string): string =>
    `${LIST_PAGE_COPY.search(type)} to ${list}`,
  add: "Add",
  hint: (type: ListType, cadence?: Cadence): string => {
    if (cadence !== undefined) {
      return `Type to find ${LISTS_COPY.itemWithArticle(type)}. Enter adds one that repeats ${CADENCE_COPY.words(cadence).adverb} if it isn’t there.`;
    }
    return `Type to find ${LISTS_COPY.itemWithArticle(type)}. Enter adds it if it isn’t there.`;
  },
  // Under the field while it holds text that no imprint has exactly.
  matches: (
    type: ListType,
    count: number,
    text: string,
    cadence?: Cadence,
  ): string => {
    let repeats = "";
    if (cadence !== undefined) {
      repeats = ` that repeats ${CADENCE_COPY.words(cadence).adverb}`;
    }
    const adds = `Enter adds “${text}” as a new ${LISTS_COPY.itemName(type)}${repeats}.`;
    if (count === 0) {
      return adds;
    }
    if (count === 1) {
      return `1 match. ${adds}`;
    }
    return `${formatCount(count)} matches. ${adds}`;
  },
  // Under the field while it holds an imprint's text exactly, which Enter
  // won't add again.
  already: (text: string, done: boolean): string => {
    if (done) {
      return `“${text}” is already done. Escape clears the search.`;
    }
    return `“${text}” is already in this scroll. Escape clears the search.`;
  },
  // In place of the imprints while nothing matches the search.
  noMatch: (type: ListType, text: string): string =>
    `No ${LISTS_COPY.itemName(type)} matches “${text}”.`,
  added: (text: string, list: string): string => `Added “${text}” to ${list}.`,
};

export { LIST_PAGE_COPY };
