import { fn } from "storybook/test";
import { ZoteroFilterMenu } from "@/client/features/zotero/zotero-filters.tsx";
import { NO_FILTERS } from "@/shared/presentation/zotero/reference-view.ts";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Zotero/Reference Filters",
  component: ZoteroFilterMenu,
  tags: ["autodocs"],
  args: { filters: NO_FILTERS, checkable: true, onChange: fn() },
});

export const NoFilters = meta.story({ args: {} });

export const WithNotes = meta.story({
  args: { filters: { ...NO_FILTERS, withNotes: true } },
});

export const WithoutCheckmarkTag = meta.story({ args: { checkable: false } });
