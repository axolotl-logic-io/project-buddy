"use client";

import { useEffect } from "react";
import { HYDRATED_ATTRIBUTE } from "@/components/use-hydrated.ts";

// Marks the document when the site layout hydrates. It stays marked until
// the next full page load.
function HydrationMark(): null {
  useEffect(() => {
    document.documentElement.setAttribute(HYDRATED_ATTRIBUTE, "");
  }, []);
  return null;
}

export { HydrationMark };
