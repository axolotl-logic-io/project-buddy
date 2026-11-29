"use client";

import { useEffect } from "react";
import { HYDRATED_ATTRIBUTE } from "@/components/use-hydrated.ts";

// Marks the document as hydrated once the boundary this renders in has
// hydrated, so every control in that boundary has its handlers from then
// on. A Suspense boundary nested inside it hydrates on its own and may
// still be waiting. The mark stays until the next full page load.
function HydrationMark(): null {
  useEffect(() => {
    document.documentElement.setAttribute(HYDRATED_ATTRIBUTE, "");
  }, []);
  return null;
}

export { HydrationMark };
