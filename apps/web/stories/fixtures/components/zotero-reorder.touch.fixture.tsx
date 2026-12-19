import type { JSX } from "react";
import { ZoteroPassagePage } from "@/client/features/zotero/zotero-passage-page.tsx";
import type { ZoteroReference } from "@/shared/contracts/zotero/zotero-passage.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();
function zoteroPassagePageFixture({
  references,
}: {
  readonly references: ZoteroReference[];
}): JSX.Element {
  return (
    <ZoteroPassagePage
      questId={GRIMOIRE_ID}
      quest="Thesis"
      back={`/grimoires/${GRIMOIRE_ID}`}
      zotero={{
        list: {
          id: PASSAGE_ID.parse(crypto.randomUUID()),
          name: "Reading",
          type: "zotero-collection",
          position: 0,
          version: 1,
        },
        collectionName: "Reading",
        checkmarkTag: "read",
        markable: true,
        checkmarksShown: true,
        syncedAt: new Date("2026-11-20T09:00:00Z"),
        unavailable: undefined,
        lastSync: {
          kind: "synced",
          at: "2026-11-20T09:00:00Z",
          sent: 0,
          notesSent: 0,
          skipped: [],
          waiting: 0,
        },
        references,
        pending: 0,
      }}
      owner={false}
    />
  );
}

export { zoteroPassagePageFixture };
