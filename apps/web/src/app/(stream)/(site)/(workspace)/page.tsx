import type { Metadata } from "next";
import type { JSX } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { ComingUp } from "@/components/coming-up.tsx";
import { FightCard } from "@/components/fight-card.tsx";
import { TodayCard, Vitals } from "@/components/health/vitals.tsx";
import { HomePlaces } from "@/components/home-places.tsx";
import { HomeTasks } from "@/components/home-tasks.tsx";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { StreakTable } from "@/components/streak-table.tsx";
import { TallyLedger } from "@/components/tally-ledger.tsx";
import { PageFrame } from "@/components/ui/page-frame.tsx";
import { readExperience } from "@/experience/experience-store.ts";
import { todayTotals } from "@/health/health.ts";
import { readActivityNow } from "@/health/health-store.ts";
import { readComingUp } from "@/lists/date-store.ts";
import { readStreakQuests } from "@/streaks/streak-store.ts";
import { readTallyQuests } from "@/tallies/tally-store.ts";
import { readTaskQuests } from "@/tasks/task-store.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

export const metadata: Metadata = { title: HOME_COPY.title };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// Home, where a signed-in user lands: a ribbon of links to Quests, the
// Grimoire and the Timer, then their health and experience as two bars
// over today's damage and healing, which open the Activity Log, then the
// streaks of their recurring tasks, the day ledger of their tallies,
// their one-off tasks and their dates coming up, across their Active
// quests.
export default async function HomePage(): Promise<JSX.Element> {
  const user = await requireUser();
  const [experience, activity, quests, tallies, tasks, dates] =
    await Promise.all([
      readExperience(user.id),
      readActivityNow(user.id),
      readStreakQuests(user.id),
      readTallyQuests(user.id),
      readTaskQuests(user.id),
      readComingUp(user.id),
    ]);
  return (
    <PageFrame>
      <PageWorkspace>
        <div className="workspace-content flex flex-col gap-6">
          <HomePlaces />
          <section aria-label={HEALTH_COPY.heading} className="home-vitals">
            <Vitals experience={experience} health={activity.health} />
            <FightCard
              atStake={activity.atStake.filter(
                ({ fightId }) => fightId === activity.fight?.id,
              )}
              circle={experience.circle}
              fight={activity.fight}
              health={activity.health}
              questFights={activity.questFights.filter(
                ({ participating }) => participating,
              )}
              recurringTasks={activity.recurringTasks}
            />
            <TodayCard today={activity.today} totals={todayTotals(activity)} />
          </section>
          <StreakTable quests={quests} />
          <TallyLedger quests={tallies} />
          <HomeTasks quests={tasks} />
          <ComingUp dates={dates} />
        </div>
      </PageWorkspace>
    </PageFrame>
  );
}
