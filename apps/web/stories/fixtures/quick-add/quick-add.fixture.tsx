import type { ComponentProps, JSX } from "react";
import { QuickAdd } from "@/client/features/quick-add/quick-add.tsx";
import {
  AccountLinks,
  PageHeader,
} from "@/client/features/site/page-header.tsx";
import { SitePanel } from "@/client/features/site/site-panel.tsx";
import type { QuickAddGrimoire } from "@/shared/domain/passages/quick-add.ts";

function quickAddFixture({
  loadAction,
  saveAction,
}: {
  readonly loadAction: () => Promise<readonly QuickAddGrimoire[]>;
  readonly saveAction: ComponentProps<typeof QuickAdd>["saveAction"];
}): JSX.Element {
  return <QuickAdd loadAction={loadAction} saveAction={saveAction} />;
}

function pageHeaderFixture({
  add,
}: {
  readonly add: JSX.Element;
}): JSX.Element {
  return (
    <PageHeader panel={<SitePanel links={<AccountLinks quickAdd={add} />} />} />
  );
}

export { pageHeaderFixture, quickAddFixture };
