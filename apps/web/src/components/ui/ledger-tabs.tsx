"use client";

import { Tabs } from "radix-ui";
import type { JSX, ReactNode } from "react";
import { POINTER_FOCUS_HANDLERS } from "@/components/tab-pointer-focus.ts";
import { FOLDER_TAB_CLASSES } from "@/components/ui/folder-tab-classes.ts";
import { formatCount } from "@/ui/copy/count.ts";

// One filter of a collection: its tab's name, how many things it holds and
// what its sheet shows.
interface LedgerPage {
  readonly value: string;
  readonly label: string;
  readonly count: number;
  readonly content: ReactNode;
}

// A collection's filters as ledger tabs: index tabs standing on one sheet,
// each naming a filter and counting what it holds. The chosen tab joins the
// sheet, which shows that filter's content. Controls that narrow or order
// every filter alike, such as Shared only or a sort, sit in the sheet's
// head under the tabs; anything else given, such as a notice, sits between
// the head and the content. Arrow keys move between the tabs.
function LedgerTabs({
  label,
  value,
  onValueChange,
  pages,
  head,
  children,
}: {
  readonly label: string;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly pages: readonly LedgerPage[];
  readonly head?: ReactNode;
  readonly children?: ReactNode;
}): JSX.Element {
  return (
    <Tabs.Root
      className="@container flex min-w-0 in-page-frame:flex-1 flex-col"
      onValueChange={onValueChange}
      value={value}
    >
      <Tabs.List
        aria-label={label}
        className="flex min-w-0 items-end @max-md:gap-0.75 gap-1 @max-md:px-1 px-2.5"
      >
        {pages.map((page) => (
          <Tabs.Trigger
            className={`group/ledger-tab @max-md:flex-col @max-md:justify-center @max-md:gap-0.5 gap-2 @max-md:px-1.75 px-3.5 @max-md:py-1 @max-md:text-dense text-ledger-tab @max-md:leading-tight data-[state=active]:z-2 data-[state=active]:bg-(--card-paper) data-pointer-focus:focus-visible:outline-none ${FOLDER_TAB_CLASSES}`}
            key={page.value}
            value={page.value}
            {...POINTER_FOCUS_HANDLERS}
          >
            {page.label}{" "}
            <span className="min-w-5.5 rounded-full bg-line/20 px-1.5 text-center font-body font-semibold text-xs tabular-nums @max-md:leading-4 leading-5 group-data-[state=active]/ledger-tab:bg-action-fill group-data-[state=active]/ledger-tab:text-on-action">
              {formatCount(page.count)}
            </span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className="relative z-1 flex min-w-0 in-page-frame:flex-1 flex-col gap-2 rounded-box in-page-frame:rounded-b-none border border-line in-page-frame:border-b-0 bg-(--card-paper) @max-md:px-0 px-2 not-has-[>header]:pt-1 in-page-frame:pb-6 pb-1 shadow-ledger-sheet">
        {head !== undefined && (
          <header className="@max-md:mx-2 flex min-w-0 flex-wrap items-center justify-between gap-x-2 border-line/45 border-b @max-md:px-0 px-1.5">
            {head}
          </header>
        )}
        {children}
        {pages.map((page) => (
          <Tabs.Content className="min-w-0" key={page.value} value={page.value}>
            {page.content}
          </Tabs.Content>
        ))}
      </div>
    </Tabs.Root>
  );
}

export { LedgerTabs };
