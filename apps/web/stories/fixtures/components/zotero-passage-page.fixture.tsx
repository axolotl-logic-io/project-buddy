// A Zotero Collection list's page in the browser, as use-cases/zotero.md
// describes it: read-only Works Cited entries with their italics, a search
// and the Filter menu,
// shared checkmarks that wait for the owner's Sync, an order of the quest's
// own, buried references, and why the collection can't be reached. What each mark and sync saves is the server tests'
// (test/integration/zotero/zotero-lists.server.test.ts).
import type { JSX } from "react";
import { ZoteroPassagePage } from "@/client/features/zotero/zotero-passage-page.tsx";
import type { ZoteroPassage } from "@/shared/contracts/zotero/zotero-passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();
function zoteroPassagePageFixture({
  zotero,
  owner,
}: {
  readonly zotero: ZoteroPassage;
  readonly owner: boolean;
}): JSX.Element {
  return (
    <ZoteroPassagePage
      questId={GRIMOIRE_ID}
      quest="Thesis"
      back={`/grimoires/${GRIMOIRE_ID}`}
      zotero={zotero}
      owner={owner}
    />
  );
}

export { GRIMOIRE_ID, zoteroPassagePageFixture };
