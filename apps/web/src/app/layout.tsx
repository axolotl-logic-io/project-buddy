import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { JSX, ReactNode } from "react";
import { ExperienceFeedback } from "@/components/experience/experience-feedback.tsx";
import { HeaderPanel } from "@/components/header-panel-control.tsx";
import { HydrationMark } from "@/components/hydration-mark.tsx";
import { PAGE_ADDRESS_HEADER } from "@/routes.ts";
import { readSavedThemeChoice } from "@/themes/saved-theme-choice.ts";
import { themeAttributes, timerThemeOverride } from "@/themes/theme-choice.ts";
import { THEME_FONT_VARIABLES } from "@/themes/theme-fonts.ts";
import { SITE_METADATA, SITE_VIEWPORT } from "./site-metadata.ts";
import "./globals.css";

export const metadata: Metadata = SITE_METADATA;
export const viewport: Viewport = SITE_VIEWPORT;
export const instant = false;

export default async function RootLayout({
  children,
  header,
}: {
  readonly children: ReactNode;
  readonly header: ReactNode;
}): Promise<JSX.Element> {
  const [appearance, requestHeaders] = await Promise.all([
    readSavedThemeChoice(),
    headers(),
  ]);
  const address = requestHeaders.get(PAGE_ADDRESS_HEADER) ?? "/";
  const [pathname = ""] = address.split("?");
  const search = new URLSearchParams(address.slice(pathname.length));

  return (
    <html
      {...themeAttributes(appearance, timerThemeOverride(pathname, search))}
      className={`${THEME_FONT_VARIABLES} h-full antialiased`}
      lang="en"
      suppressHydrationWarning={true}
    >
      <body className="flex min-h-full flex-col">
        <HeaderPanel>
          <ExperienceFeedback>{header}</ExperienceFeedback>
          <main className="flex flex-1 flex-col">{children}</main>
        </HeaderPanel>
        <HydrationMark />
      </body>
    </html>
  );
}
