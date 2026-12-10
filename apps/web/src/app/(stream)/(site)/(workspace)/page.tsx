import type { Metadata } from "next";
import type { JSX } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { ComingUp } from "@/components/coming-up.tsx";
import { FightCard } from "@/components/fight-card.tsx";
import { FolioDivider } from "@/components/folio-divider.tsx";
import { Vitals } from "@/components/health/vitals.tsx";
import { HomePlaces } from "@/components/home-places.tsx";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { SectionRule } from "@/components/section-rule.tsx";
import { StreakTable } from "@/components/streak-table.tsx";
import { Card } from "@/components/ui/card.tsx";
import { PageFrame } from "@/components/ui/page-frame.tsx";
import { readExperience } from "@/experience/experience-store.ts";
import { fightView } from "@/fights/fight-view.ts";
import { readActivityNow } from "@/health/health-store.ts";
import { readComingUp, readDateLists } from "@/lists/date-store.ts";
import { readStreakTaskLists } from "@/streaks/streak-add-store.ts";
import { readStreakQuests } from "@/streaks/streak-store.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

export const metadata: Metadata = { title: HOME_COPY.title };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// Home, where a signed-in user lands: a ribbon of links to Quests, the
// Grimoire if they turned on Rites, the Timer and the Badlands, then their health, experience
// and Fight card, followed by recurring tasks and dates across their Active quests, each
// with a row that adds to a chosen list. The vitals, Fight card, each cadence
// and Coming Up are cards. The links lead straight into the vitals, an
// ornamented rule closes the cards, and quiet rules separate the cadences.
export default async function HomePage(): Promise<JSX.Element> {
  const user = await requireUser();
  const [experience, activity, quests, taskLists, dates, dateLists] =
    await Promise.all([
      readExperience(user.id),
      readActivityNow(user.id),
      readStreakQuests(user.id),
      readStreakTaskLists(user.id),
      readComingUp(user.id),
      readDateLists(user.id),
    ]);
  return (
    <PageFrame>
      <PageWorkspace>
        <div className="workspace-content home-folio flex flex-col gap-6">
          <div className="flex flex-col">
            <HomePlaces rites={user.ritesEnabled} />
            <FolioDivider />
          </div>
          <section aria-label={HEALTH_COPY.heading} className="home-vitals">
            <Card as="div" className="flex flex-col gap-3">
              <Vitals experience={experience} health={activity.health} />
            </Card>
            <FightCard onHome={true} view={fightView(activity)} />
          </section>
          <SectionRule />
          <StreakTable quests={quests} taskLists={taskLists} />
          <SectionRule />
          <ComingUp dates={dates} lists={dateLists} />
        </div>
      </PageWorkspace>
    </PageFrame>
  );
}
