"use client";

import type { Route } from "next";
import { type JSX, useCallback, useId, useState } from "react";
import type { PinChanger } from "@/components/folio-list.ts";
import { PinnedListCard } from "@/components/pinned-list-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { splitReferences } from "@/zotero/reference-view.ts";
import type {
  ZoteroList,
  ZoteroReference,
} from "@/zotero/zotero-list-store.ts";
import {
  REFERENCE_BODY,
  REFERENCE_LIST,
  REFERENCE_ROW,
} from "./reference-classes.ts";
import { WorksCitedText } from "./zotero-references.tsx";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;

function References({
  label,
  references,
}: {
  readonly label: string;
  readonly references: readonly ZoteroReference[];
}): JSX.Element | null {
  if (references.length === 0) {
    return null;
  }
  return (
    <ul aria-label={label} className={REFERENCE_LIST}>
      {references.map((reference) => (
        <li key={reference.id} className={REFERENCE_ROW}>
          <div className={REFERENCE_BODY}>
            <WorksCitedText entry={reference.entry} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// A pinned Zotero Collection list on the quest's Overview: its heading
// row and every reference, read only, with the buried ones folded under
// Buried.
function ZoteroListSection({
  zotero,
  href,
  onPin,
}: {
  readonly zotero: ZoteroList;
  readonly href: Route;
  readonly onPin: PinChanger;
}): JSX.Element {
  const buriedId = useId();
  const [buriedOpen, setBuriedOpen] = useState<boolean>(false);
  const toggleBuried = useCallback((): void => {
    setBuriedOpen((shown) => !shown);
  }, []);
  const { list } = zotero;
  const { open, buried } = splitReferences(zotero.references);
  return (
    <PinnedListCard
      list={list}
      href={href}
      size={COPY.count(open.length)}
      onPin={onPin}
    >
      <References label={list.name} references={open} />
      {buried.length > 0 && (
        <>
          <div className="-mx-1.5 flex flex-wrap items-center gap-x-1 border-line/50 border-t text-sm [.pinned-head+&]:border-t-0">
            <Button
              variant="quiet"
              className="group ms-auto gap-1 px-2 font-normal text-muted text-sm no-underline hover:text-foreground"
              aria-expanded={buriedOpen}
              aria-controls={buriedId}
              onClick={toggleBuried}
            >
              <Icon
                className="group-aria-expanded:rotate-90"
                name="chevron-right"
              />
              {QUEST_OVERVIEW_COPY.pinned.buried(buried.length)}
            </Button>
          </div>
          <div
            id={buriedId}
            className="border-line/30 border-t py-1"
            hidden={!buriedOpen}
          >
            <References label={COPY.buried} references={buried} />
          </div>
        </>
      )}
    </PinnedListCard>
  );
}

export { ZoteroListSection };
