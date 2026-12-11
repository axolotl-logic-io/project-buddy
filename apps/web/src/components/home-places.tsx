import { Swords } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { JSX, ReactNode } from "react";
import { Icon } from "@/components/ui/icon.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

function HomePlace({
  href,
  children,
}: {
  readonly href: Route;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <li className="flex items-center @max-sm:not-first:before:hidden not-first:before:h-5 not-first:before:border-line not-first:before:border-l">
      <Link
        className="flex min-h-(--target-size) items-center @max-sm:gap-1 gap-2 rounded-control @max-sm:px-0 px-3 font-heading @max-sm:text-base text-accent text-xl hover:underline hover:underline-offset-4 @max-home-places:group-data-rites:text-sm"
        href={href}
      >
        {children}
      </Link>
    </li>
  );
}

// The ribbon at the top of Home: links out to Quests, the Grimoire when
// rites is true, the Timer and the Badlands, named as the site panel's
// Places names them.
function HomePlaces({ rites }: { readonly rites: boolean }): JSX.Element {
  return (
    <nav aria-label={SITE_PANEL_COPY.placesLabel} className="@container">
      <ul
        className="group flex flex-wrap items-center justify-center gap-x-1.5"
        data-rites={rites || undefined}
      >
        <HomePlace href="/quests">
          <Icon name="compass" />
          {QUESTS_COPY.headerLink}
        </HomePlace>
        {rites === true && (
          <HomePlace href="/grimoire">
            <Icon name="book" />
            {GRIMOIRE_COPY.heading}
          </HomePlace>
        )}
        <HomePlace href="/timer">
          <Icon name="hourglass" />
          {TIMER_COPY.panelLink}
        </HomePlace>
        <HomePlace href="/badlands">
          <span className="icon">
            <Swords aria-hidden="true" />
          </span>
          {FIGHTS_COPY.badlands}
        </HomePlace>
      </ul>
    </nav>
  );
}

export { HomePlaces };
