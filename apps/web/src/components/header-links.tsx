import type { JSX } from "react";
import { currentUser } from "@/auth/current-user.ts";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import {
  type HeaderBreadcrumb,
  headerBreadcrumbs,
  publicBreadcrumbs,
} from "@/components/header-breadcrumbs.ts";
import { NewQuest } from "@/components/new-quest.tsx";
import { NewRite } from "@/components/new-rite.tsx";
import { SignedInHeader } from "@/components/signed-in-header.tsx";
import { TimerPreferences } from "@/components/timer/timer-preferences.tsx";
import { TimerTrailTools } from "@/components/timer/timer-trail-tools.tsx";
import { TrailRename } from "@/components/trail-rename.tsx";

// Shared header rendering for streamed and complete pages.
// A signed-out visitor gets the trail of a page anyone may open,
// such as a timer link's, and no other. A quest names the quest a
// Badlands page was opened for.
async function HeaderLinksAt({
  path,
  quest: questId,
  section,
}: {
  readonly path: readonly string[];
  readonly quest?: string | undefined;
  readonly section?: string | undefined;
}): Promise<JSX.Element> {
  const user = await currentUser();
  const signedIn = user !== undefined;
  let resolved: readonly HeaderBreadcrumb[];
  if (signedIn) {
    resolved = await headerBreadcrumbs(user, path, { quest: questId, section });
  } else {
    resolved = await publicBreadcrumbs(path);
  }
  const breadcrumbs: readonly Breadcrumb[] = resolved.map(
    ({ rename, timer, ...item }, place) => {
      if (rename !== undefined) {
        return {
          ...item,
          action: <TrailRename subject={rename} />,
        };
      }
      if (timer !== undefined) {
        return {
          ...item,
          action: <TimerTrailTools schedule={timer} signedIn={signedIn} />,
        };
      }
      const current = place === resolved.length - 1;
      if (current && path[0] === "timer" && path.length === 1) {
        return { ...item, action: <TimerPreferences /> };
      }
      if (current && signedIn && path[0] === "quests" && path.length === 1) {
        return { ...item, action: <NewQuest /> };
      }
      if (current && signedIn && path[0] === "grimoire" && path.length === 1) {
        return { ...item, action: <NewRite /> };
      }
      return item;
    },
  );
  const compactTitle =
    path.length === 2 && (path[0] === "quests" || path[0] === "grimoire");
  return SignedInHeader({ breadcrumbs, compactTitle });
}

export { HeaderLinksAt };
