import { Swords } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";
import { Icon } from "@/components/ui/icon.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The ribbon at the top of Home: links out to Quests, the Grimoire when
// rites is true, the Timer and the Badlands, named as the site panel's
// Places names them.
function HomePlaces({ rites }: { readonly rites: boolean }): JSX.Element {
  return (
    <nav aria-label={SITE_PANEL_COPY.placesLabel} className="home-places">
      <ul className="home-places-list">
        <li>
          <Link className="home-place" href="/quests">
            <Icon name="compass" />
            {QUESTS_COPY.headerLink}
          </Link>
        </li>
        {rites === true && (
          <li>
            <Link className="home-place" href="/grimoire">
              <Icon name="book" />
              {GRIMOIRE_COPY.heading}
            </Link>
          </li>
        )}
        <li>
          <Link className="home-place" href="/timer">
            <Icon name="hourglass" />
            {TIMER_COPY.panelLink}
          </Link>
        </li>
        <li>
          <Link className="home-place" href="/badlands">
            <span className="icon">
              <Swords aria-hidden="true" />
            </span>
            {FIGHTS_COPY.badlands}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export { HomePlaces };
