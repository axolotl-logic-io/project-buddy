import type { JSX } from "react";
import { COMPLETE_PAGE_PATH } from "@/page-delivery.ts";

// A browser without scripting asks for a complete page when a streamed
// part of the page needs a script to reveal it.
function CompletePageRefresh(): JSX.Element {
  return (
    <noscript>
      <meta
        content={`0;url=${COMPLETE_PAGE_PATH}`}
        data-complete-page-refresh=""
        httpEquiv="refresh"
      />
    </noscript>
  );
}

export { CompletePageRefresh };
