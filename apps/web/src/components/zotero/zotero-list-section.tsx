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
  const headingId = useId();
  const buriedId = useId();
  const [buriedOpen, setBuriedOpen] = useState<boolean>(false);
  const toggleBuried = useCallback((): void => {
    setBuriedOpen((shown) => !shown);
  }, []);
  const { list } = zotero;
  const { open, buried } = splitReferences(zotero.references);
  return (
    <section aria-labelledby={headingId} className="pinned-list list-section">
      <PinnedListHead
        list={list}
        href={href}
        size={COPY.count(open.length)}
        headingId={headingId}
        onPin={onPin}
      />
      <References label={list.name} references={open} />
      {buried.length > 0 && (
        <>
          <div className="pinned-foot">
            <Button
              variant="quiet"
              className="pinned-fold"
              aria-expanded={buriedOpen}
              aria-controls={buriedId}
              onClick={toggleBuried}
            >
              <Icon name="chevron-right" />
              {QUEST_OVERVIEW_COPY.pinned.buried(buried.length)}
            </Button>
          </div>
          <div id={buriedId} className="pinned-folded" hidden={!buriedOpen}>
            <References label={COPY.buried} references={buried} />
          </div>
        </>
      )}
    </section>
  );
}

export { ZoteroListSection };
