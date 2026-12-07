"use client";

import { type JSX, type ReactNode, useMemo, useState } from "react";
import {
  type ListHandoff,
  ListHandoffContext,
  type ListReceipt,
} from "@/components/list-handoff.ts";

function ListChangeHandoff({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const [receipt, setReceipt] = useState<ListReceipt>();
  const value = useMemo(
    (): ListHandoff => ({ receipt, offer: setReceipt }),
    [receipt],
  );
  return <ListHandoffContext value={value}>{children}</ListHandoffContext>;
}

export { ListChangeHandoff };
