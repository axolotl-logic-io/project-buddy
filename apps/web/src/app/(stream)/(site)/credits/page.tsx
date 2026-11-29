import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";

export const metadata: Metadata = {
  title: CREDITS_COPY.title,
};

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// Public attribution for adapted content, place icons and sound effects, on
// a panel as the not-found and error pages are.
export default function CreditsPage(): JSX.Element {
  return (
    <div className="page-column">
      <div className="panel flex flex-col gap-4" data-frame="feature">
        <h1 className="page-heading">{CREDITS_COPY.heading}</h1>
        <p>
          {CREDITS_COPY.iconCredit(
            <a className="text-link" href="https://lucide.dev" key="lucide">
              {CREDITS_COPY.iconLibrary}
            </a>,
            <Link
              className="text-link"
              href="/licenses/lucide.txt"
              key="isc"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.iconLicense}
            </Link>,
          )}
        </p>
        <p>
          {CREDITS_COPY.soundCredit(
            <a
              className="text-link"
              href="https://opengameart.org/content/512-sound-effects-8-bit-style"
              key="collection"
            >
              {CREDITS_COPY.soundCollection}
            </a>,
            CREDITS_COPY.soundAuthor,
            <Link
              className="text-link"
              href="/licenses/retro-sound-effects.txt"
              key="cc0"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.soundLicense}
            </Link>,
          )}
        </p>
      </div>
    </div>
  );
}
