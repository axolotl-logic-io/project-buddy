import { Tabs } from "@base-ui/react/tabs";
import type { JSX } from "react";
import { Button } from "@/client/shared/ui/button.tsx";
import { Tab, TabList } from "@/client/shared/ui/tabs.tsx";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { SETTINGS_COPY } from "@/shared/presentation/copy/settings.ts";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import { BackLink } from "@/shared/presentation/ui/back-link.tsx";
import { PanelRows } from "@/shared/presentation/ui/panel-section.tsx";

const DRAFT_ITEM = "Draft outline";

const FOLDER_TAB = "Chronicle";

const SELECTED_ROW = "Chosen row";

const HIGHLIGHTED_ROW = "Highlighted row";
function touchActionsFixture(): JSX.Element {
  return (
    <div>
      <Button variant="primary">{ESSAY_COPY.save}</Button>
      <Button tone="danger">{ESSAY_COPY.notes.delete}</Button>
      <Button variant="secondary">{ESSAY_COPY.cancel}</Button>
      <Button variant="chip">{GRIMOIRE_OVERVIEW_COPY.pinned.title}</Button>
      <Button variant="icon" icon="settings" label={SETTINGS_COPY.heading} />
      <Button
        variant="icon"
        icon="trash"
        tone="danger"
        label={ESSAY_COPY.remove}
      />
      <PanelRows>
        <Button variant="row">{ESSAY_COPY.rename}</Button>
      </PanelRows>
      <Button variant="item">{DRAFT_ITEM}</Button>
      <Button variant="link">
        {GRIMOIRE_OVERVIEW_COPY.newPassage.details}
      </Button>
      <Button variant="link" tone="danger">
        {ZOTERO_COPY.settings.discardConfirm.confirm}
      </Button>
      <BackLink href="#back">{GRIMOIRE_OVERVIEW_COPY.newPassage.back}</BackLink>
      <Tabs.Root value={null}>
        <TabList appearance="segmented">
          <Tab appearance="segmented" value="sample">
            {ZOTERO_COPY.notes.heading}
          </Tab>
        </TabList>
      </Tabs.Root>
      <Tabs.Root value={null}>
        <TabList appearance="folder">
          <Tab appearance="folder" value="sample">
            {FOLDER_TAB}
          </Tab>
        </TabList>
      </Tabs.Root>
    </div>
  );
}

function panelRowsFixture(): JSX.Element {
  return (
    <PanelRows>
      <Button variant="row">{PASSAGES_COPY.kinds.plain}</Button>
      <Button variant="row" data-state="checked">
        {SELECTED_ROW}
      </Button>
      <Button variant="row" data-highlighted="">
        {HIGHLIGHTED_ROW}
      </Button>
    </PanelRows>
  );
}

export {
  DRAFT_ITEM,
  FOLDER_TAB,
  HIGHLIGHTED_ROW,
  panelRowsFixture,
  SELECTED_ROW,
  touchActionsFixture,
};
