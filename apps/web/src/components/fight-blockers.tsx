"use client";

import Link from "next/link";
import { type JSX, use } from "react";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import type { FightBlocker } from "@/fights/fight-view.ts";

// What stops a fight starting or being joined, each with a link to where
// the user can clear it. A link to the page the user is on is left out.
function FightBlockers({
  blockers,
  here,
  className = "",
}: {
  readonly blockers: readonly FightBlocker[];
  readonly here?: string | undefined;
  readonly className?: string;
}): JSX.Element {
  const follow = use(QuestPanelNavigationContext);
  return (
    <ul className={`fight-blockers ${className}`}>
      {blockers.map(({ text, action }) => (
        <li key={text}>
          {text}
          {action !== undefined && action.href !== here && (
            <>
              {" "}
              <Link
                className="fight-blocker-action text-link"
                href={action.href}
                onNavigate={follow}
              >
                {action.label}
              </Link>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export { FightBlockers };
