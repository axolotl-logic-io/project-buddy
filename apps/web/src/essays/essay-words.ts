import type { ListId } from "@/lists/list.ts";
import type { LocalDate } from "@/streaks/streaks.ts";

const WORDS_PER_EXPERIENCE = 100;

interface EssayWords {
  readonly id: ListId;
  readonly title: string;
  readonly count: number;
  readonly days: readonly {
    readonly date: LocalDate;
    readonly total: number;
  }[];
}

interface EssayToolsView extends EssayWords {
  readonly today: LocalDate;
  readonly wordsToExperience: number;
}

const SIGNED_WORDS = new Intl.NumberFormat("en", { signDisplay: "exceptZero" });

function signedWords(words: number): string {
  if (words < 0) {
    return `−${SIGNED_WORDS.format(-words).slice(1)}`;
  }
  return SIGNED_WORDS.format(words);
}

export type { EssayToolsView, EssayWords };
export { signedWords, WORDS_PER_EXPERIENCE };
