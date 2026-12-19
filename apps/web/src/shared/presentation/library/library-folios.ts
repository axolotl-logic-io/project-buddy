// The library's folios and matches as the library shows them, with each
// list's summary as the Overview shows it.
import type { LibraryPin } from "@/shared/contracts/library/library-pin.ts";
import type {
  LibraryGrimoire,
  LibraryPassage,
} from "@/shared/contracts/library/library-search.ts";
import type { MoveGrimoire } from "@/shared/contracts/passages/move-choices.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { LibraryEntry } from "@/shared/domain/library/library-data.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import type { LocalDate } from "@/shared/domain/streaks/streaks.ts";
import type { TallyGrimoire } from "@/shared/domain/tallies/tally.ts";
import type { PassageSummary } from "@/shared/presentation/passages/passage-summary.ts";

interface LibraryFolio {
  readonly id: GrimoireId;
  readonly passages: readonly PassageSummary[];
  readonly defaultPassages: readonly PassageId[];
  readonly today: LocalDate | undefined;
  readonly tallies: TallyGrimoire | undefined;
}

interface LibraryMatch {
  readonly quest: LibraryGrimoire;
  readonly listId: PassageId;
  readonly passage: LibraryPassage | undefined;
  readonly folio: PassageSummary | undefined;
  readonly matches: readonly PassageSummary["contents"][number]["id"][];
  readonly today: LocalDate | undefined;
  readonly tallies: TallyGrimoire | undefined;
  readonly moveGrimoires: readonly MoveGrimoire[];
}

interface LibraryProps {
  readonly entries: readonly LibraryEntry[];
  readonly needsLife?: boolean;
  readonly pins: readonly LibraryPin[];
  readonly folios: readonly LibraryFolio[];
  readonly query: string;
  readonly matches: readonly LibraryMatch[];
}

function shownFolios(
  folio: LibraryFolio | undefined,
  selected: readonly PassageId[] | null,
): PassageSummary[] {
  if (folio === undefined) {
    return [];
  }
  const byId = new Map(folio.passages.map((entry) => [entry.list.id, entry]));
  return (selected ?? folio.defaultPassages).flatMap((id) => {
    const entry = byId.get(id);
    if (entry === undefined) {
      return [];
    }
    return [entry];
  });
}

export type { LibraryFolio, LibraryMatch, LibraryProps };
export { shownFolios };
