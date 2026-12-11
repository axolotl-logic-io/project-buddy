"use client";

import type { Route } from "next";
import Link from "next/link";
import { type JSX, type ReactNode, type Ref, useCallback, useId } from "react";
import type { PinChanger } from "@/components/folio-list.ts";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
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
      className="in-[.pinned-head]:w-8 in-[.pinned-head]:min-w-8 shrink-0 px-0 text-muted hover:text-primary data-[pinned=true]:text-primary"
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

// A pinned list, named by its linked heading, with its reorder handle,
// size and pin above the list's contents.
function PinnedListCard({
  list,
  href,
  size,
  onPin,
  className = "",
  ref,
  children,
}: {
  readonly list: List;
  readonly href: Route;
  readonly size: string;
  readonly onPin: PinChanger;
  readonly className?: string;
  readonly ref?: Ref<HTMLElement>;
  readonly children: ReactNode;
}): JSX.Element {
  const headingId = useId();
  return (
    <Card
      aria-labelledby={headingId}
      className={`pinned-list flex min-w-0 list-section flex-col px-3 pt-0 pb-1 group-data-[tile-selected=true]/pinned-tile:border-primary [&>.editable-list]:py-1 [&>.notice-slot>.editable-list]:py-1 [&>.notice-slot>.notice]:mt-2 [&>.notice-slot>.notice]:rounded-none [&>.notice-slot>.notice]:border-0 [&>.notice-slot>.notice]:bg-transparent [&>.notice-slot>.notice]:p-0 [&>.notice-slot>.notice]:text-muted [&>.zotero-references]:py-1 ${className}`}
      ref={ref}
    >
      <div className="pinned-head -mx-1.5 flex items-center gap-1 border-line/50 border-b">
        <ReorderHandle id={list.id} text={list.name} />
        <Icon name={`list-${list.type}`} className="shrink-0 text-primary" />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 pb-1">
          <h4
            className="flex min-w-0 max-w-full flex-auto items-center gap-2 font-heading font-semibold text-base"
            id={headingId}
          >
            <Link
              className="flex min-h-(--target-size) min-w-0 items-center py-2 text-foreground no-underline hover:underline"
              href={href}
            >
              <span className="wrap-anywhere">{list.name}</span>
            </Link>
          </h4>
          <span className="shrink-0 whitespace-nowrap text-muted text-sm">
            {size}
          </span>
        </div>
        <PinToggle list={list} pinned={true} place="pinned" onPin={onPin} />
      </div>
      {children}
    </Card>
  );
}

export { PinnedListCard, PinToggle };
