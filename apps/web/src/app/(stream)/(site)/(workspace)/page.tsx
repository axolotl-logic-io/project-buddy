import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { ComingUp } from "@/components/coming-up.tsx";
import { FightCard } from "@/components/fight-card.tsx";
import { Vitals } from "@/components/health/vitals.tsx";
import { HomePlaces } from "@/components/home-places.tsx";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { StreakTable } from "@/components/streak-table.tsx";
import { TallyLedger } from "@/components/tally-ledger.tsx";
import { PageFrame } from "@/components/ui/page-frame.tsx";
import { readExperience } from "@/experience/experience-store.ts";
import { fightView } from "@/fights/fight-view.ts";
import { readActivityNow } from "@/health/health-store.ts";
import { readComingUp } from "@/lists/date-store.ts";
import { readStreakTaskLists } from "@/streaks/streak-add-store.ts";
import { readStreakQuests } from "@/streaks/streak-store.ts";
import { readTallyQuests } from "@/tallies/tally-store.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

export const metadata: Metadata = { title: HOME_COPY.title };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// Home, where a signed-in user lands: a ribbon of links to Quests, the
// Grimoire, the Timer and the Badlands, then their health and experience
// with a link to the Activity Log. Streaks,
// Tallies and Coming up show recurring tasks, tallies and upcoming dates
// across their Active quests.
export default async function HomePage(): Promise<JSX.Element> {
  const user = await requireUser();
  const [experience, activity, quests, taskLists, tallies, dates] =
    await Promise.all([
      readExperience(user.id),
      readActivityNow(user.id),
      readStreakQuests(user.id),
      readStreakTaskLists(user.id),
      readTallyQuests(user.id),
      readComingUp(user.id),
    ]);
  return (
    <PageFrame>
      <PageWorkspace>
        <div className="workspace-content flex flex-col gap-6">
          <HomePlaces />
          <section aria-label={HEALTH_COPY.heading} className="home-vitals">
            <Vitals experience={experience} health={activity.health} />
            <FightCard onHome={true} view={fightView(activity)} />
            <Link
              className="inline-flex min-h-(--target-size) items-center self-start text-link text-sm"
              href="/activity-log"
            >
              {HEALTH_COPY.logLink}
            </Link>
          </section>
          <StreakTable quests={quests} taskLists={taskLists} />
          <TallyLedger quests={tallies} />
          <ComingUp dates={dates} />
        </div>
      </PageWorkspace>
    </PageFrame>
  );
}
