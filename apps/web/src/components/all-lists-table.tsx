"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";
import {
  type FolioList,
  folioMatches,
  folioSize,
  type PinChanger,
} from "@/components/folio-list.ts";
import { PinToggle } from "@/components/pinned-list-head.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const COPY: typeof QUEST_OVERVIEW_COPY.allLists = QUEST_OVERVIEW_COPY.allLists;

// Every list of the quest, under its pinned lists, as a table: each row's
// pin, which pins the list after the pinned lists or unpins it, its type's
// glyph, its name, linked to its List page, and its size. On a narrow
// screen the size moves under the name. While the add box holds a search,
// the table shows only the lists that hold it, pinned or not, each with
// how many of its list items or references match and a link to each.
// newList is New list, under the table.
function AllListsTable({
  questId,
  lists,
  pins,
  search,
  today,
  onPin,
  newList,
}: {
  readonly questId: QuestId;
  readonly lists: readonly FolioList[];
  readonly pins: readonly ListId[];
  // The add box's search, or "" when there is none.
  readonly search: string;
  readonly today: LocalDate | undefined;
  readonly onPin: PinChanger;
  readonly newList: ReactNode;
}): JSX.Element {
  const headingId = useId();
  const pinned = new Set(pins);
  const rows = lists.flatMap((folio) => {
    const matches = folioMatches(questId, folio, search);
    if (search !== "" && matches.length === 0) {
      return [];
    }
    return [{ folio, matches }];
  });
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
      {rows.length > 0 && (
        <table className="all-lists-table" aria-labelledby={headingId}>
          <thead>
            <tr>
              <th scope="col" className="all-lists-pin">
                <span className="sr-only">{COPY.pinned}</span>
              </th>
              <th scope="col" className="all-lists-kind">
                <span className="sr-only">{COPY.kind}</span>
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
            {rows.flatMap(({ folio, matches }) => {
              const { list, href } = folio;
              const size = folioSize(folio, today);
              const isPinned = pinned.has(list.id);
              const row = (
                <tr
                  key={list.id}
                  className="all-lists-row"
                  data-pinned={isPinned}
                  data-found={matches.length > 0}
                >
                  <td className="all-lists-pin">
                    <PinToggle
                      list={list}
                      pinned={isPinned}
                      place="all-lists"
                      onPin={onPin}
                    />
                  </td>
                  <td className="all-lists-kind">
                    <Icon name={`list-${list.type}`} />
                    <span className="sr-only">
                      {LISTS_COPY.types[list.type]}
                    </span>
                  </td>
                  <th scope="row" className="all-lists-name">
                    <Link className="all-lists-link" href={href}>
                      <span className="wrap-anywhere">{list.name}</span>
                    </Link>
                    {matches.length > 0 && (
                      <span className="all-lists-matches">
                        <span aria-hidden={true} className="list-section-dot" />{" "}
                        {COPY.matches(matches.length)}
                      </span>
                    )}
                    <span className="all-lists-meta">{size}</span>
                  </th>
                  <td className="all-lists-size">{size}</td>
                </tr>
              );
              if (matches.length === 0) {
                return [row];
              }
              // The matches go in a row of their own, under the list's.
              return [
                row,
                <tr key={`${list.id}-found`} className="all-lists-found-row">
                  <td className="all-lists-pin" />
                  <td className="all-lists-kind" />
                  <td className="all-lists-found" colSpan={2}>
                    <ul aria-label={COPY.matchesIn(list.name)}>
                      {matches.map((match) => (
                        <li key={match.id}>
                          <Link className="all-lists-match" href={match.href}>
                            <span className="wrap-anywhere">{match.text}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      )}
      {rows.length === 0 && search !== "" && (
        <p className="list-page-empty">{COPY.noMatch(search)}</p>
      )}
      <div className="all-lists-foot">{newList}</div>
    </section>
  );
}

export { AllListsTable };
