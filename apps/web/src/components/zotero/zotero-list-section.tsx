"use client";

import type { Route } from "next";
import { type JSX, useCallback, useId, useState } from "react";
import type { PinChanger } from "@/components/folio-list.ts";
import { PinnedListHead } from "@/components/pinned-list-head.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { splitReferences } from "@/zotero/reference-view.ts";
import { entryHolds } from "@/zotero/works-cited.ts";
import type {
  ZoteroList,
  ZoteroReference,
} from "@/zotero/zotero-list-store.ts";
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
    <ul aria-label={label} className="zotero-references">
      {references.map((reference) => (
        <li key={reference.id} className="zotero-reference">
          <div className="zotero-reference-body">
            <WorksCitedText entry={reference.entry} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// A pinned Zotero Collection list on the quest's Overview: its heading
// row and every reference, read only, with the buried ones folded under
// Buried. While the add box holds a search, it shows each reference that
// holds it, and Buried opens when one of its references does.
function ZoteroListSection({
  zotero,
  href,
  search,
  onPin,
}: {
  readonly zotero: ZoteroList;
  readonly href: Route;
  readonly search: string;
  readonly onPin: PinChanger;
}): JSX.Element {
  const headingId = useId();
  const buriedId = useId();
  const [buriedOpen, setBuriedOpen] = useState(false);
  const toggleBuried = useCallback((): void => {
    setBuriedOpen((shown) => !shown);
  }, []);
  const { list } = zotero;
  const { open, buried } = splitReferences(zotero.references);
  const searched = search.trim();
  let openInView = open;
  let buriedInView = buried;
  let buriedShown = buriedOpen;
  if (searched !== "") {
    openInView = open.filter((reference) =>
      entryHolds(reference.entry, searched),
    );
    buriedInView = buried.filter((reference) =>
      entryHolds(reference.entry, searched),
    );
    if (buriedInView.length > 0) {
      buriedShown = true;
    }
  }
  return (
    <section aria-labelledby={headingId} className="pinned-list list-section">
      <PinnedListHead
        list={list}
        href={href}
        size={COPY.count(open.length)}
        headingId={headingId}
        onPin={onPin}
      />
      <References label={list.name} references={openInView} />
      {openInView.length === 0 && searched !== "" && (
        <p className="list-page-empty">{COPY.noMatch(searched)}</p>
      )}
      {buried.length > 0 && (
        <>
          <div className="pinned-foot">
            <Button
              variant="quiet"
              className="pinned-fold"
              aria-expanded={buriedShown}
              aria-controls={buriedId}
              onClick={toggleBuried}
            >
              <Icon name="chevron-right" />
              {QUEST_OVERVIEW_COPY.pinned.buried(buried.length)}
            </Button>
          </div>
          <div
            id={buriedId}
            className="pinned-folded"
            hidden={buriedShown !== true}
          >
            <References label={COPY.buried} references={buriedInView} />
          </div>
        </>
      )}
    </section>
  );
}

export { ZoteroListSection };
