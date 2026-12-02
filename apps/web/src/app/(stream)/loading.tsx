import type { JSX } from "react";
import { LoadingHeader } from "@/components/page-header.tsx";
import { CompletePageRefresh } from "./complete-page-refresh.tsx";

// The boundary above the shared site layout streams this shell on first
// load. A browser without scripting can't reveal what streams after it, so
// it asks for complete pages instead, and comes back to this one.
export default function SiteLoading(): JSX.Element {
  return (
    <>
      <LoadingHeader />
      <main className="flex flex-1 flex-col" />
      <CompletePageRefresh />
    </>
  );
}
