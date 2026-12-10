"use client";

import { createContext, use } from "react";
import type { ListAddress } from "@/lists/list-path.ts";

interface ListReceipt {
  readonly source: ListAddress;
  readonly target: ListAddress;
  readonly version: number;
  readonly status: string;
  readonly redoDestination?: ListAddress;
}

interface ListHandoff {
  readonly receipt: ListReceipt | undefined;
  readonly offer: (receipt: ListReceipt | undefined) => void;
}

const ListHandoffContext = createContext<ListHandoff | undefined>(undefined);
ListHandoffContext.displayName = "ListHandoff";

function useListHandoff(address: ListAddress | undefined): ListHandoff {
  const context = use(ListHandoffContext);
  const current = context?.receipt;
  let receipt: ListReceipt | undefined;
  if (
    address !== undefined &&
    current?.target.questId === address.questId &&
    current.target.listId === address.listId &&
    current.target.itemId === address.itemId
  ) {
    receipt = current;
  }
  return { receipt, offer: context?.offer ?? ignore };
}

function ignore(): void {
  // An isolated list has no other page to hand its change to.
}

export type { ListHandoff, ListReceipt };
export { ListHandoffContext, useListHandoff };
