"use client";

import { DropdownMenu } from "radix-ui";
import { type JSX, type ReactNode, useCallback } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { formatCount } from "@/ui/copy/count.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import {
  filtersOn,
  NO_FILTERS,
  type ReferenceFilters,
} from "@/zotero/reference-view.ts";

const COPY: typeof ZOTERO_COPY.filters = ZOTERO_COPY.filters;

// Keeps the menu open after a filter changes, so both can change at once.
function keepOpen(event: Event): void {
  event.preventDefault();
}

// One filter's checkbox item, which turns that filter on or off and leaves
// the others as they are.
function FilterItem({
  name,
  filters,
  onChange,
  children,
}: {
  readonly name: keyof ReferenceFilters;
  readonly filters: ReferenceFilters;
  readonly onChange: (filters: ReferenceFilters) => void;
  readonly children: ReactNode;
}): JSX.Element {
  const change = useCallback(
    (checked: boolean): void => {
      onChange({ ...filters, [name]: checked });
    },
    [filters, name, onChange],
  );
  return (
    <DropdownMenu.CheckboxItem
      className="editable-menu-item zotero-filter-item"
      checked={filters[name]}
      onCheckedChange={change}
      onSelect={keepOpen}
    >
      <span className="zotero-filter-box" aria-hidden="true">
        <DropdownMenu.ItemIndicator>
          <Icon name="check" />
        </DropdownMenu.ItemIndicator>
      </span>
      {children}
    </DropdownMenu.CheckboxItem>
  );
}

// The Filter button beside a Zotero Collection list's search, with how
// many filters are on, and its menu of them. The filters that read
// checkmarks are offered only while the list shows them.
function ZoteroFilterMenu({
  filters,
  checkable,
  onChange,
}: {
  readonly filters: ReferenceFilters;
  readonly checkable: boolean;
  readonly onChange: (filters: ReferenceFilters) => void;
}): JSX.Element {
  const on = filtersOn(filters);
  const clear = useCallback((): void => {
    onChange(NO_FILTERS);
  }, [onChange]);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild={true}>
        <Button
          variant="secondary"
          className="zotero-filter-open data-[on=true]:border-primary data-[on=true]:bg-secondary-surface"
          data-on={on > 0}
          aria-label={COPY.openWith(on)}
          title={COPY.open}
        >
          <Icon name="filter" />
          <span className="zotero-filter-label">{COPY.open}</span>
          {on > 0 && (
            <span className="zotero-filter-count" aria-hidden="true">
              {formatCount(on)}
            </span>
          )}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="editable-menu" align="end">
        <DropdownMenu.Label className="editable-menu-label">
          {COPY.label}
        </DropdownMenu.Label>
        {checkable === true && (
          <FilterItem name="hideChecked" filters={filters} onChange={onChange}>
            {COPY.hideChecked}
          </FilterItem>
        )}
        <FilterItem name="withNotes" filters={filters} onChange={onChange}>
          {COPY.withNotes}
        </FilterItem>
        {checkable === true && (
          <FilterItem
            name="uncheckedOrNotes"
            filters={filters}
            onChange={onChange}
          >
            {COPY.uncheckedOrNotes}
          </FilterItem>
        )}
        <DropdownMenu.Separator className="zotero-filter-rule" />
        <DropdownMenu.Item
          className="editable-menu-item"
          onSelect={clear}
          disabled={on === 0}
        >
          {COPY.clear}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

export { ZoteroFilterMenu };
