"use client";

import type { Route } from "next";
import Link from "next/link";
import { type JSX, useCallback } from "react";
import type { PinChanger } from "@/components/folio-list.ts";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { ReorderHandle } from "@/components/ui/reorderable-list.tsx";
import type { List } from "@/lists/list-store.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

// A list's pin, filled while the list is pinned, named Pin or Unpin and
// the list's name. place tells a pinned list's own pin from its row's in
// the All lists table, which takes focus when the pinned list leaves.
function PinToggle({
  list,
  pinned,
  place,
  onPin,
}: {
  readonly list: List;
  readonly pinned: boolean;
  readonly place: "pinned" | "all-lists";
  readonly onPin: PinChanger;
}): JSX.Element {
  const toggle = useCallback((): void => {
    onPin(list.id, !pinned);
  }, [list.id, onPin, pinned]);
  let label = QUEST_OVERVIEW_COPY.pin(list.name);
  let icon: "pin" | "pinned" = "pin";
  if (pinned) {
    label = QUEST_OVERVIEW_COPY.unpin(list.name);
    icon = "pinned";
  }
  return (
    <Button
      variant="quiet"
      className="pin-toggle"
      aria-label={label}
      title={label}
      data-pin-toggle={list.id}
      data-place={place}
      data-pinned={pinned}
      onClick={toggle}
    >
      <Icon name={icon} />
    </Button>
  );
}

// A pinned list's heading row: the handle that reorders the pinned lists,
// the list type's glyph, its name, linked to its List page, its size, and
// its filled pin, which unpins it. The diamond before the name shows
// while the pinned list is the add box's.
function PinnedListHead({
  list,
  href,
  size,
  headingId,
  onPin,
}: {
  readonly list: List;
  readonly href: Route;
  readonly size: string;
  readonly headingId: string;
  readonly onPin: PinChanger;
}): JSX.Element {
  return (
    <div className="pinned-head">
      <ReorderHandle id={list.id} text={list.name} />
      <Icon name={`list-${list.type}`} className="pinned-glyph" />
      <div className="pinned-label">
        <h4 className="pinned-title" id={headingId}>
          <span aria-hidden={true} className="list-section-mark" />
          <Link className="pinned-name" href={href}>
            <span className="wrap-anywhere">{list.name}</span>
          </Link>
        </h4>
        <span className="pinned-size">{size}</span>
      </div>
      <PinToggle list={list} pinned={true} place="pinned" onPin={onPin} />
    </div>
  );
}

export { PinnedListHead, PinToggle };
