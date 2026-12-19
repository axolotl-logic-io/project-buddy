"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type JSX,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  pinLibraryGrimoireAction,
  placeLibraryPinAction,
  prepareLibraryLifeAction,
  setLibraryPinPassagesAction,
} from "@/actions/library/library-pin-actions.ts";
import { takeLeftGrimoire } from "@/client/features/grimoires/left-grimoire.ts";
import { NewGrimoire } from "@/client/features/grimoires/new-grimoire.tsx";
import { GrimoireSeal } from "@/client/features/library/grimoire-seal.tsx";
import {
  GrimoireMarks,
  LibraryRows,
} from "@/client/features/library/library-rows.tsx";
import { PinnedGrimoireCard } from "@/client/features/library/pinned-grimoire-card.tsx";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import { PinnedTiles } from "@/client/shared/ui/pinned-tiles.tsx";
import { SearchField } from "@/client/shared/ui/search-field.tsx";
import { useNotification } from "@/client/shared/ui/use-notification.ts";
import { usePinSaver } from "@/client/shared/use-pin-saver.ts";
import type { LibraryPin } from "@/shared/contracts/library/library-pin.ts";
import { GRIMOIRE_ID, type GrimoireId } from "@/shared/domain/ids.ts";
import type { LibraryEntry } from "@/shared/domain/library/library-data.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import {
  type PinEdge,
  pinRows,
  withPinChange,
} from "@/shared/domain/passages/passage-pin-layout.ts";
import { LIBRARY_PATH } from "@/shared/domain/routes.ts";
import { GRIMOIRE_MEMBERS_COPY } from "@/shared/presentation/copy/grimoire-members.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
import { grimoirePath } from "@/shared/presentation/grimoires/grimoire-path.ts";
import {
  type LibraryFolio,
  type LibraryMatch,
  type LibraryProps,
  shownFolios,
} from "@/shared/presentation/library/library-folios.ts";
import { Card } from "@/shared/presentation/ui/card.tsx";
import {
  FinderLink,
  FinderRow,
} from "@/shared/presentation/ui/finder-results.tsx";
import { FolioSection } from "@/shared/presentation/ui/folio-section.tsx";
import { FormStatus, Notice } from "@/shared/presentation/ui/form-message.tsx";
import { Icon } from "@/shared/presentation/ui/icon.tsx";
import { SearchHighlight } from "@/shared/presentation/ui/search-highlight.tsx";
import { SectionHead } from "@/shared/presentation/ui/section-head.tsx";

const SEARCH_DELAY_MS = 250;
type Arrangement = Parameters<typeof withPinChange<GrimoireId>>[1];
type LibraryChange =
  | Arrangement
  | {
      readonly kind: "shows";
      readonly id: GrimoireId;
      readonly passages: readonly PassageId[] | null;
    };

function withLibraryChange(
  pins: readonly LibraryPin[],
  change: LibraryChange,
): readonly LibraryPin[] {
  if (change.kind === "shows") {
    return pins.map((pin) => {
      if (pin.id === change.id) {
        return { ...pin, shownPassageIds: change.passages };
      }
      return pin;
    });
  }
  const selections = new Map(pins.map((pin) => [pin.id, pin.shownPassageIds]));
  return withPinChange(pins, change).map((pin) => ({
    ...pin,
    shownPassageIds: selections.get(pin.id) ?? null,
  }));
}

function LibraryBrowse({
  entries,
  savedPins,
  folios,
  preparingLife,
}: {
  readonly entries: readonly LibraryEntry[];
  readonly savedPins: readonly LibraryPin[];
  readonly folios: readonly LibraryFolio[];
  readonly preparingLife: boolean;
}): JSX.Element {
  const { pins, save, refocus } = usePinSaver(
    savedPins,
    withLibraryChange,
    "library-table",
    LIBRARY_COPY.failed,
  );
  const [showDeleted, setShowDeleted] = useState<boolean>(false);
  const pinnedHeadingId = useId();
  const tableHeadingId = useId();
  const pin = useCallback(
    (id: GrimoireId, pinned: boolean): void => {
      reportAsyncEventFailure(
        save({ kind: "pin", id, pinned }, () =>
          pinLibraryGrimoireAction(id, pinned),
        ),
      );
    },
    [save],
  );
  const pinFromCard = useCallback(
    (id: GrimoireId, pinned: boolean): void => {
      refocus(id);
      pin(id, pinned);
    },
    [pin, refocus],
  );
  const choosePassages = useCallback(
    (id: GrimoireId, passages: readonly PassageId[] | null): void => {
      reportAsyncEventFailure(
        save({ kind: "shows", id, passages }, () =>
          setLibraryPinPassagesAction(id, passages),
        ),
      );
    },
    [save],
  );
  const toggleDeleted = useCallback((): void => {
    setShowDeleted((shown) => !shown);
  }, []);
  const move = useCallback(
    (
      id: string,
      target: string | undefined,
      edge?: PinEdge,
    ): Promise<boolean> => {
      const source = GRIMOIRE_ID.safeParse(id).data;
      const destination = GRIMOIRE_ID.optional().safeParse(target);
      if (source === undefined || !destination.success) {
        return Promise.resolve(false);
      }
      return save(
        { kind: "move", id: source, target: destination.data, edge },
        () => placeLibraryPinAction(source, destination.data, edge),
      );
    },
    [save],
  );
  const byId = new Map(entries.map((entry) => [entry.quest.id, entry]));
  const folioById = new Map(folios.map((folio) => [folio.id, folio]));
  const pinById = new Map(pins.map((each) => [each.id, each]));
  const shownById = new Map(
    pins.map(({ id, shownPassageIds }) => [
      id,
      shownFolios(folioById.get(id), shownPassageIds),
    ]),
  );
  let deletedLabel: string = LIBRARY_COPY.showDeleted;
  if (showDeleted) {
    deletedLabel = LIBRARY_COPY.hideDeleted;
  }
  return (
    <>
      <FolioSection aria-labelledby={pinnedHeadingId} className="gap-2">
        <SectionHead
          id={pinnedHeadingId}
          title={LIBRARY_COPY.pinned}
          detail={
            <>
              {LIBRARY_COPY.pinCount(pins.length)}
              {pins.length > 1 && (
                <>
                  {LIBRARY_COPY.separator}
                  {LIBRARY_COPY.drag}
                </>
              )}
            </>
          }
        />
        {pins.length === 0 && <Notice>{LIBRARY_COPY.emptyPins}</Notice>}
        {pins.length > 0 && (
          <PinnedTiles
            label={LIBRARY_COPY.pinned}
            onMove={move}
            className="items-stretch"
            tiles={pinRows(pins).flatMap((row) =>
              row.flatMap((id) => {
                const entry = byId.get(id);
                if (entry === undefined) {
                  return [];
                }
                const folio = folioById.get(id);
                const selected = pinById.get(id)?.shownPassageIds ?? null;
                const shown = shownById.get(id) ?? [];
                return [
                  {
                    id,
                    label: entry.quest.name,
                    paired:
                      row.length === 2 &&
                      row.every(
                        (each) => (shownById.get(each)?.length ?? 0) < 2,
                      ),
                    card: (
                      <PinnedGrimoireCard
                        entry={entry}
                        folio={folio}
                        selected={selected}
                        shown={shown}
                        onPin={pinFromCard}
                        onShow={choosePassages}
                      />
                    ),
                  },
                ];
              }),
            )}
          />
        )}
      </FolioSection>
      <FolioSection aria-labelledby={tableHeadingId} className="gap-2">
        <SectionHead
          id={tableHeadingId}
          title={LIBRARY_COPY.all}
          detail={LIBRARY_COPY.sorted}
        />
        <LibraryRows
          headingId={tableHeadingId}
          entries={entries.filter(
            ({ quest }) => showDeleted || quest.status !== "deleted",
          )}
          pinned={new Set(pinById.keys())}
          onPin={pin}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <NewGrimoire disabled={preparingLife} />
          <Button
            variant="link"
            size="sm"
            onClick={toggleDeleted}
            aria-expanded={showDeleted}
          >
            {deletedLabel}
          </Button>
        </div>
      </FolioSection>
    </>
  );
}

function LibraryResults({
  query,
  entries,
  matches,
}: {
  readonly query: string;
  readonly entries: readonly LibraryEntry[];
  readonly matches: readonly LibraryMatch[];
}): JSX.Element {
  const nameHits = entries.filter(({ quest }) =>
    quest.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const grimoiresHeadingId = useId();
  const passagesHeadingId = useId();
  const spellHits = matches.reduce(
    (count, match) => count + match.matches.length,
    0,
  );
  return (
    <FolioSection aria-label={LIBRARY_COPY.results} className="gap-4">
      {nameHits.length === 0 && matches.length === 0 && (
        <Notice>{LIBRARY_COPY.noMatches}</Notice>
      )}
      {nameHits.length > 0 && (
        <section
          aria-labelledby={grimoiresHeadingId}
          className="flex flex-col gap-2"
        >
          <SectionHead
            id={grimoiresHeadingId}
            title={LIBRARY_COPY.grimoires}
            detail={LIBRARY_COPY.pinCount(nameHits.length)}
          />
          <Card as="div" className="px-3 py-1">
            <ul aria-label={LIBRARY_COPY.grimoires}>
              {nameHits.map((entry) => (
                <FinderRow key={entry.quest.id} compact={true}>
                  <GrimoireSeal quest={entry.quest} />
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <FinderLink
                      href={grimoirePath(entry.quest.id)}
                      compact={true}
                    >
                      <SearchHighlight text={entry.quest.name} query={query} />
                    </FinderLink>
                    <GrimoireMarks entry={entry} />
                  </div>
                </FinderRow>
              ))}
            </ul>
          </Card>
        </section>
      )}
      {matches.length > 0 && (
        <section
          aria-labelledby={passagesHeadingId}
          className="flex flex-col gap-2"
        >
          <SectionHead
            id={passagesHeadingId}
            title={LIBRARY_COPY.passageMatches}
            detail={
              <>
                {LIBRARY_COPY.passageCount(matches.length)}
                {LIBRARY_COPY.separator}
                {LIBRARY_COPY.spellCount(spellHits)}
              </>
            }
          />
          {matches.map(
            ({
              quest,
              listId,
              passage,
              folio,
              matches: ids,
              today,
              tallies,
              moveGrimoires,
            }) => {
              const name = passage?.name ?? folio?.list.name;
              if (name === undefined) {
                return null;
              }
              return (
                <Card key={listId} className="px-3 py-1">
                  <h3 className="flex flex-wrap items-center gap-x-2 font-heading font-semibold text-sm">
                    <GrimoireSeal quest={quest} />
                    <Link
                      className="inline-flex min-h-target items-center hover:underline"
                      href={grimoirePath(quest.id)}
                    >
                      {quest.name}
                    </Link>
                    <Icon name="chevron-right" />
                    <Link
                      className="wrap-anywhere inline-flex min-h-target items-center hover:underline"
                      href={grimoirePath(quest.id, listId)}
                    >
                      <SearchHighlight text={name} query={query} />
                    </Link>
                  </h3>
                  {folio !== undefined && (
                    <EditablePassage
                      key={listId}
                      view="matches"
                      query={query}
                      matches={ids}
                      questId={quest.id}
                      list={folio.list}
                      contents={folio.contents}
                      today={today}
                      tallies={tallies}
                      moveGrimoires={moveGrimoires}
                    />
                  )}
                </Card>
              );
            },
          )}
        </section>
      )}
    </FolioSection>
  );
}

function Library({
  entries,
  needsLife = false,
  pins,
  folios,
  query,
  matches,
}: LibraryProps): JSX.Element {
  const router = useRouter();
  const notify = useNotification();
  const fieldRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [lifePrepared, setLifePrepared] = useState<boolean>(false);
  const [, startSearch] = useTransition();
  const value = draft ?? query;
  const search = value.trim();
  const preparingLife = needsLife === true && !lifePrepared;
  let settling: "" | undefined;
  if (preparingLife) {
    settling = "";
  }

  useEffect(() => {
    if (preparingLife) {
      startTransition(async () => {
        try {
          await prepareLibraryLifeAction();
        } catch {
          notify(LIBRARY_COPY.failed, { error: true });
        } finally {
          setLifePrepared(true);
        }
      });
    }
  }, [preparingLife, notify]);
  useEffect(() => {
    const left = takeLeftGrimoire();
    if (left !== undefined) {
      notify(GRIMOIRE_MEMBERS_COPY.left(left), { focus: true });
    }
  }, [notify]);
  useEffect(() => {
    function focusSearch(event: globalThis.KeyboardEvent): void {
      const { key, metaKey, ctrlKey, altKey, target } = event;
      if (
        key === LIBRARY_COPY.shortcut &&
        !metaKey &&
        !ctrlKey &&
        !altKey &&
        target instanceof HTMLElement &&
        !target.isContentEditable &&
        !target.matches("input, textarea, select") &&
        target.closest("[role=dialog]") === null
      ) {
        event.preventDefault();
        fieldRef.current?.focus();
      }
    }
    document.addEventListener("keydown", focusSearch);
    return (): void => {
      document.removeEventListener("keydown", focusSearch);
    };
  }, []);
  useEffect(() => {
    if (search === query) {
      return;
    }
    const timer = setTimeout(() => {
      let href: string = LIBRARY_PATH;
      if (search !== "") {
        href += `?q=${encodeURIComponent(search)}`;
      }
      startSearch(() => {
        router.replace(href, { scroll: false });
      });
    }, SEARCH_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [query, router, search]);
  return (
    <div className="flex min-w-0 flex-col gap-5" data-settling={settling}>
      <SearchField
        frame="library"
        label={LIBRARY_COPY.search}
        shortcut={LIBRARY_COPY.shortcut}
        inputRef={fieldRef}
        value={value}
        onValueChange={setDraft}
      />
      {search !== "" && query !== search && (
        <FormStatus>{LIBRARY_COPY.searching}</FormStatus>
      )}
      {search !== "" && query === search && (
        <LibraryResults entries={entries} matches={matches} query={search} />
      )}
      {search === "" && (
        <LibraryBrowse
          entries={entries}
          savedPins={pins}
          folios={folios}
          preparingLife={preparingLife}
        />
      )}
    </div>
  );
}

export { Library };
