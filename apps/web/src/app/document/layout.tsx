import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { JSX, ReactNode } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { userMessage } from "@/errors/app-error.ts";
import { PAGE_ADDRESS_HEADER, SUBMISSION_PROBLEM } from "@/page-delivery.ts";
import { readSavedThemeChoice } from "@/themes/saved-theme-choice.ts";
import { timerThemeOverride } from "@/themes/theme-choice.ts";
import SiteLayout from "../(stream)/(site)/layout.tsx";
import { SiteDocument } from "../site-document.tsx";
import { SITE_METADATA, SITE_VIEWPORT } from "../site-metadata.ts";

export const metadata: Metadata = SITE_METADATA;
export const viewport: Viewport = SITE_VIEWPORT;

// Every complete page is rendered for its request, as a whole.
export const instant = false;

// The route files here re-export the site's streamed pages, layouts and
// error boundaries at the same addresses, with their segment config. They
// are files, not links: `next dev` waits for its watcher to see every page,
// and its watcher doesn't follow links. This root layout gives those same
// entry points a complete HTML response, outside the streaming boundary and
// in the saved appearance, for a browser that cannot run scripts.
export default async function DocumentLayout({
  children,
}: {
  readonly children: ReactNode;
}): Promise<JSX.Element> {
  const [appearance, requestHeaders] = await Promise.all([
    readSavedThemeChoice(),
    headers(),
  ]);
  const address = requestHeaders.get(PAGE_ADDRESS_HEADER) ?? "/";
  const [pathname = ""] = address.split("?");
  const path = pathname.split("/").filter(Boolean);
  const search = new URLSearchParams(address.slice(pathname.length));
  return (
    <SiteDocument
      appearance={appearance}
      themeOverride={timerThemeOverride(pathname, search)}
    >
      <SiteLayout
        header={
          <HeaderLinksAt
            path={path}
            quest={search.get("quest") ?? undefined}
            section={search.get("section") ?? undefined}
          />
        }
      >
        {search.get(SUBMISSION_PROBLEM) === "updating" && (
          <Alert>{userMessage("updating")}</Alert>
        )}
        {children}
      </SiteLayout>
    </SiteDocument>
  );
}
