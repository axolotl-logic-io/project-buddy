import type { JSX } from "react";
import { currentUser } from "@/auth/current-user.ts";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import {
  type HeaderBreadcrumb,
  headerBreadcrumbs,
  publicBreadcrumbs,
} from "@/components/header-breadcrumbs.ts";
import { SignedInHeader } from "@/components/signed-in-header.tsx";
import { TimerTrailTools } from "@/components/timer/timer-trail-tools.tsx";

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
    ({ timer, ...item }) => {
      if (timer !== undefined) {
        return {
          ...item,
          action: <TimerTrailTools schedule={timer} signedIn={signedIn} />,
        };
      }
      return item;
    },
  );
  const compactTitle = path.length === 2 && path[0] === "quests";
  return SignedInHeader({ breadcrumbs, compactTitle });
}

export { HeaderLinksAt };
