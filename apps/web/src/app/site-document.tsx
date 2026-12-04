import React, { type JSX, type ReactNode } from "react";
import { SAVED_THEME_SCRIPT, themeAttributes } from "@/themes/theme-choice.ts";
import { THEME_FONT_VARIABLES } from "@/themes/theme-fonts.ts";
import type { ThemeChoice, ThemeMode } from "@/themes/themes.ts";
import { TimerLinkTheme } from "@/themes/timer-link-theme.tsx";
import { FIRST_FRAME_CONTENT_ID } from "./first-frame.ts";
import "./globals.css";

// React reveals a streamed page no sooner than 300 ms after the browser's
// first frame, to batch reveals. When the page follows the loading shell
// within milliseconds, painting the shell first would hold the page back
// that long. The browser holds its first frame until it parses the page's
// content marker, if it has one. The script also releases the frame when
// the response has been parsed, reveal scripts and all, or after
// FIRST_FRAME_HOLD_MS, so a slower response can still paint the shell.
// A link added later can't hold a frame.
const HOLD_ID = "first-frame-hold";
const FIRST_FRAME_HOLD_MS = 200;
const RELEASE_HOLD = `(function(){var h=document.getElementById("${HOLD_ID}");function go(){if(h)h.remove()}setTimeout(go,${FIRST_FRAME_HOLD_MS});document.addEventListener("readystatechange",go)})()`;

// The document every root layout renders, in the appearance its HTML
// starts with. The saved appearance replaces it before the first paint,
// so <html> may differ from the HTML by the time React hydrates.
function SiteDocument({
  appearance,
  children,
  themeOverride,
}: {
  readonly appearance: ThemeChoice;
  readonly children: ReactNode;
  readonly themeOverride?: ThemeMode | undefined;
}): JSX.Element {
  return (
    <html
      {...themeAttributes(appearance, themeOverride)}
      className={`${THEME_FONT_VARIABLES} h-full antialiased`}
      lang="en"
      suppressHydrationWarning={true}
    >
      <head>
        <script>{SAVED_THEME_SCRIPT}</script>
        <link
          blocking="render"
          href={`#${FIRST_FRAME_CONTENT_ID}`}
          id={HOLD_ID}
          rel="expect"
        />
        <script>{RELEASE_HOLD}</script>
      </head>
      <body className="flex min-h-full flex-col">
        <React.Suspense fallback={null}>
          <TimerLinkTheme />
        </React.Suspense>
        {children}
      </body>
    </html>
  );
}

export { SiteDocument };
