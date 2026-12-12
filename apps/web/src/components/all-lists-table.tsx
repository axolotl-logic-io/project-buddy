"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";
import {
  type FolioList,
  folioSize,
  type PinChanger,
} from "@/components/folio-list.ts";
import { PinToggle } from "@/components/pinned-list-card.tsx";
import { ScrollCount } from "@/components/scroll-heading.tsx";
import {
  FolioSection,
  FolioSectionHeading,
} from "@/components/ui/folio-section.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { ListId } from "@/lists/list.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const COPY: typeof QUEST_OVERVIEW_COPY.allLists = QUEST_OVERVIEW_COPY.allLists;

// Every list of the quest, under its pinned lists, as a table: each row's
// pin, which pins the list after the pinned lists or unpins it, its type's
// glyph, its name, linked to its List page, and its size. On a narrow
// screen the size moves under the name. newList is New list, under the
// table.
function AllListsTable({
  lists,
  pins,
  today,
  onPin,
  newList,
}: {
  readonly lists: readonly FolioList[];
  readonly pins: readonly ListId[];
  readonly today: LocalDate | undefined;
  readonly onPin: PinChanger;
  readonly newList: ReactNode;
}): JSX.Element {
  const headingId = useId();
  const pinned = new Set(pins);
  return (
    <FolioSection aria-labelledby={headingId} container={true}>
      <FolioSectionHeading id={headingId}>
        {COPY.title}{" "}
        <ScrollCount className="text-sm">
          {COPY.count(lists.length)}
        </ScrollCount>
      </FolioSectionHeading>
      {lists.length > 0 && (
        <table
          className="w-full border-collapse text-base"
          aria-labelledby={headingId}
        >
          <thead>
            <tr className="[&>th]:border-line/60 [&>th]:border-b [&>th]:py-1 [&>th]:text-start [&>th]:font-normal [&>th]:text-muted [&>th]:text-xs [&>th]:tracking-wide">
              <th scope="col" className="w-(--target-size)">
                <span className="sr-only">{COPY.pinned}</span>
              </th>
              <th scope="col" className="w-6">
                <span className="sr-only">{COPY.type}</span>
              </th>
              <th scope="col" className="px-1.5">
                {COPY.name}
              </th>
              <th scope="col" className="@max-folio:hidden px-1.5 text-end!">
                {COPY.size}
              </th>
            </tr>
          </thead>
          <tbody>
            {lists.map((folio) => {
              const { list, href } = folio;
              const size = folioSize(folio, today);
              const isPinned = pinned.has(list.id);
              return (
                <tr
                  key={list.id}
                  className="[&>td]:border-line/25 [&>td]:border-b [&>td]:align-middle [&>th]:border-line/25 [&>th]:border-b [&>th]:align-middle"
                  data-pinned={isPinned}
                >
                  <td className="w-(--target-size)">
                    <PinToggle
                      list={list}
                      pinned={isPinned}
                      place="all-lists"
                      onPin={onPin}
                    />
                  </td>
                  <td className="w-6 text-primary">
                    <Icon name={`list-${list.type}`} />
                    <span className="sr-only">
                      {LISTS_COPY.types[list.type]}
                    </span>
                  </td>
                  <th scope="row" className="px-1.5 text-start font-normal">
                    <Link
                      className="inline-flex @max-folio:min-h-8 min-h-(--target-size) pointer-coarse:min-h-(--target-size) items-center @max-folio:pt-1.5 text-foreground no-underline hover:underline"
                      href={href}
                    >
                      <span className="wrap-anywhere">{list.name}</span>
                    </Link>
                    <span className="@max-folio:block hidden @max-folio:pb-1.5 text-muted text-sm">
                      {size}
                    </span>
                  </th>
                  <td className="@max-folio:hidden whitespace-nowrap px-1.5 text-end text-muted text-sm">
                    {size}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap items-center justify-end gap-x-3 [&>.notice]:rounded-none [&>.notice]:border-0 [&>.notice]:bg-transparent [&>.notice]:p-0 [&>.notice]:text-muted [&>.notice]:text-sm [&_.all-lists-new]:font-normal [&_.all-lists-new]:text-primary [&_.all-lists-new]:text-sm">
        {newList}
      </div>
    </FolioSection>
  );
}

export { AllListsTable };
