import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";

export const metadata: Metadata = {
  title: CREDITS_COPY.title,
};

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// Public attribution for adapted content, place icons, sound effects and
// monster art, on a panel as the not-found and error pages are.
export default function CreditsPage(): JSX.Element {
  return (
    <div className="page-column">
      <div className="panel flex flex-col gap-4" data-frame="feature">
        <FrameCorners />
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
            CREDITS_COPY.soundPacks.map(({ title, author, href }) => (
              <span key={href}>
                {CREDITS_COPY.soundPack(
                  <a className="text-link" href={href} key="pack">
                    {title}
                  </a>,
                  author,
                )}
              </span>
            )),
            <Link
              className="text-link"
              href="/licenses/sound-effects.txt"
              key="cc-by"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.soundLicense}
            </Link>,
          )}
        </p>
        <p>
          {CREDITS_COPY.artCredit(
            <a
              className="text-link"
              href={CREDITS_COPY.artSource}
              key="game-icons"
            >
              {CREDITS_COPY.artSourceName}
            </a>,
            <Link
              className="text-link"
              href="/licenses/monster-art.txt"
              key="cc-by-3"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.artLicense}
            </Link>,
          )}
        </p>
        <p>{CREDITS_COPY.artDrawings}</p>
      </div>
    </div>
  );
}
