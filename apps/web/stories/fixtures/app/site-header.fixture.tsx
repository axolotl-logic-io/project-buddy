import type { JSX } from "react";
import { HeaderLinksAt } from "@/server/views/site/header-links.tsx";

// Render the header shared by the explicit @header routes and complete pages.
function siteHeaderAt(
  path: readonly string[],
  section?: string,
): Promise<JSX.Element> {
  return HeaderLinksAt({ path, section });
}

export { siteHeaderAt };
