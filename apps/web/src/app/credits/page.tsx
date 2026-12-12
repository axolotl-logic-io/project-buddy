import type { Metadata } from "next";
import type { JSX } from "react";
import { PageFrame } from "@/components/ui/page-frame.tsx";
import { Panel } from "@/components/ui/panel.tsx";
import { Heading, TextLink } from "@/components/ui/typography.tsx";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";

export const metadata: Metadata = {
  title: CREDITS_COPY.title,
};

// Public attribution for adapted content, place icons, sound effects and
// monster art, on a panel as the not-found and error pages are.
export default function CreditsPage(): JSX.Element {
  return (
    <PageFrame>
      <Panel className="flex flex-col gap-4" emphasis="feature">
        <Heading as="h1" size="page">
          {CREDITS_COPY.heading}
        </Heading>
        <p>
          {CREDITS_COPY.iconCredit(
            <TextLink as="a" href="https://lucide.dev" key="lucide">
              {CREDITS_COPY.iconLibrary}
            </TextLink>,
            <TextLink
              href="/licenses/lucide.txt"
              key="isc"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.iconLicense}
            </TextLink>,
          )}
        </p>
        <p>
          {CREDITS_COPY.soundCredit(
            CREDITS_COPY.soundPacks.map(({ title, author, href }) => (
              <span key={href}>
                {CREDITS_COPY.soundPack(
                  <TextLink as="a" href={href} key="pack">
                    {title}
                  </TextLink>,
                  author,
                )}
              </span>
            )),
            <TextLink
              href="/licenses/sound-effects.txt"
              key="cc-by"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.soundLicense}
            </TextLink>,
          )}
        </p>
        <p>
          {CREDITS_COPY.artCredit(
            <TextLink as="a" href={CREDITS_COPY.artSource} key="game-icons">
              {CREDITS_COPY.artSourceName}
            </TextLink>,
            <TextLink
              href="/licenses/monster-art.txt"
              key="cc-by-3"
              prefetch={false}
              rel="license"
            >
              {CREDITS_COPY.artLicense}
            </TextLink>,
          )}
        </p>
        <p>{CREDITS_COPY.artDrawings}</p>
      </Panel>
    </PageFrame>
  );
}
