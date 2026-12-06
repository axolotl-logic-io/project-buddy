"use client";

import { Tabs } from "radix-ui";
import type { JSX, ReactNode } from "react";
import { POINTER_FOCUS_HANDLERS } from "@/components/tab-pointer-focus.ts";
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
    <Tabs.Root className="ledger" onValueChange={onValueChange} value={value}>
      <Tabs.List aria-label={label} className="ledger-tabs">
        {pages.map((page) => (
          <Tabs.Trigger
            className="ledger-tab"
            key={page.value}
            value={page.value}
            {...POINTER_FOCUS_HANDLERS}
          >
            {page.label}{" "}
            <span className="ledger-count">{formatCount(page.count)}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className="ledger-sheet">
        {head !== undefined && <div className="ledger-head">{head}</div>}
        {children}
        {pages.map((page) => (
          <Tabs.Content
            className="ledger-page"
            key={page.value}
            value={page.value}
          >
            {page.content}
          </Tabs.Content>
        ))}
      </div>
    </Tabs.Root>
  );
}

export { LedgerTabs };
