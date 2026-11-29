"use client";

import { DropdownMenu } from "radix-ui";
import { type JSX, type ReactNode, useCallback } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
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

function FilterItem({
  checked,
  onCheckedChange,
  children,
}: {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <DropdownMenu.CheckboxItem
      className="editable-menu-item zotero-filter-item"
      checked={checked}
      onCheckedChange={onCheckedChange}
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
// many filters are on, and its menu of them. Hide checked is offered only
// while the list shows checkmarks.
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
  const { hideChecked, withNotes } = filters;
  const changeHideChecked = useCallback(
    (checked: boolean): void => onChange({ hideChecked: checked, withNotes }),
    [onChange, withNotes],
  );
  const changeWithNotes = useCallback(
    (checked: boolean): void => onChange({ hideChecked, withNotes: checked }),
    [onChange, hideChecked],
  );
  const clear = useCallback((): void => onChange(NO_FILTERS), [onChange]);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild={true}>
        <Button
          variant="secondary"
          className="zotero-filter-open"
          data-on={on > 0}
          aria-label={COPY.openWith(on)}
          title={COPY.open}
        >
          <Icon name="filter" />
          <span className="zotero-filter-label">{COPY.open}</span>
          {on > 0 && (
            <span className="zotero-filter-count" aria-hidden="true">
              {on}
            </span>
          )}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="editable-menu" align="end">
        <DropdownMenu.Label className="editable-menu-label">
          {COPY.label}
        </DropdownMenu.Label>
        {checkable === true && (
          <FilterItem checked={hideChecked} onCheckedChange={changeHideChecked}>
            {COPY.hideChecked}
          </FilterItem>
        )}
        <FilterItem checked={withNotes} onCheckedChange={changeWithNotes}>
          {COPY.withNotes}
        </FilterItem>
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
