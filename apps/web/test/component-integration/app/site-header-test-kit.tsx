import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

// Render the header shared by the explicit @header routes and complete pages.
function siteHeaderAt(path: readonly string[]): Promise<JSX.Element> {
  return HeaderLinksAt({ path });
}

export { siteHeaderAt };
