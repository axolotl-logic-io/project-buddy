"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";
import {
  type FolioList,
  folioSize,
  type PinChanger,
} from "@/components/folio-list.ts";
import { PinToggle } from "@/components/pinned-list-head.tsx";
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
    <section aria-labelledby={headingId} className="all-lists">
      <h3 className="folio-heading" id={headingId}>
        {COPY.title}
        <span className="folio-heading-count">
          {" "}
          <span aria-hidden={true} className="list-section-dot" />{" "}
          {COPY.count(lists.length)}
        </span>
      </h3>
      {lists.length > 0 && (
        <table className="all-lists-table" aria-labelledby={headingId}>
          <thead>
            <tr>
              <th scope="col" className="all-lists-pin">
                <span className="sr-only">{COPY.pinned}</span>
              </th>
              <th scope="col" className="all-lists-type">
                <span className="sr-only">{COPY.type}</span>
              </th>
              <th scope="col" className="all-lists-name">
                {COPY.name}
              </th>
              <th scope="col" className="all-lists-size">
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
                  className="all-lists-row"
                  data-pinned={isPinned}
                >
                  <td className="all-lists-pin">
                    <PinToggle
                      list={list}
                      pinned={isPinned}
                      place="all-lists"
                      onPin={onPin}
                    />
                  </td>
                  <td className="all-lists-type">
                    <Icon name={`list-${list.type}`} />
                    <span className="sr-only">
                      {LISTS_COPY.types[list.type]}
                    </span>
                  </td>
                  <th scope="row" className="all-lists-name">
                    <Link className="all-lists-link" href={href}>
                      <span className="wrap-anywhere">{list.name}</span>
                    </Link>
                    <span className="all-lists-meta">{size}</span>
                  </th>
                  <td className="all-lists-size">{size}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="all-lists-foot">{newList}</div>
    </section>
  );
}

export { AllListsTable };
