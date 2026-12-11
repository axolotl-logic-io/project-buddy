"use client";

import { type JSX, use } from "react";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { TextLink } from "@/components/ui/typography.tsx";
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
    <ul
      className={`wrap-anywhere mb-2.5 flex flex-col gap-1 text-sm ${className}`}
    >
      {blockers.map(({ text, action }) => (
        <li key={text}>
          {text}
          {action !== undefined && action.href !== here && (
            <>
              {" "}
              <TextLink
                className="pointer-coarse:wrap-anywhere pointer-coarse:inline-flex pointer-coarse:min-h-(--target-size) pointer-coarse:min-w-(--target-size) pointer-coarse:max-w-full pointer-coarse:items-center"
                href={action.href}
                onNavigate={follow}
              >
                {action.label}
              </TextLink>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export { FightBlockers };
