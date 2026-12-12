"use client";

import { type JSX, type ReactNode, useCallback } from "react";
import {
  ActionsMenu,
  MenuAction,
  MenuCheck,
  MenuSeparator,
} from "@/components/ui/actions-menu.tsx";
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
    <MenuCheck
      checked={filters[name]}
      onCheckedChange={change}
      onSelect={keepOpen}
    >
      {children}
    </MenuCheck>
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
    <ActionsMenu
      label={COPY.openWith(on)}
      heading={COPY.label}
      trigger={
        <Button
          variant="secondary"
          className="min-h-(--target-size) shrink-0 gap-2 data-[on=true]:border-primary data-[on=true]:bg-secondary-surface"
          data-on={on > 0}
          aria-label={COPY.openWith(on)}
          title={COPY.open}
        >
          <Icon name="filter" />
          <span className="@max-zotero-filter:sr-only">{COPY.open}</span>
          {on > 0 && (
            <span
              className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 font-bold text-on-primary text-xs"
              aria-hidden="true"
            >
              {formatCount(on)}
            </span>
          )}
        </Button>
      }
    >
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
      <MenuSeparator />
      <MenuAction onSelect={clear} disabled={on === 0}>
        {COPY.clear}
      </MenuAction>
    </ActionsMenu>
  );
}

export { ZoteroFilterMenu };
