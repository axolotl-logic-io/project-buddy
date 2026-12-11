import Link from "next/link";
import type { JSX } from "react";
import { EssayTools } from "@/components/essay/essay-tools.tsx";
import { FightCard } from "@/components/fight-card.tsx";
import { QuestPanelTabs } from "@/components/quest-panel-tabs.tsx";
import { QuestPanelTimeLeft } from "@/components/quest-panel-time-left.tsx";
import { QuestStatusControls } from "@/components/quest-status-controls.tsx";
import { QuestTimer } from "@/components/timer/quest-timer.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { EssayAddress } from "@/essays/essay-store.ts";
import type { EssayToolsView } from "@/essays/essay-words.ts";
import { fightView } from "@/fights/fight-view.ts";
import type { Activity } from "@/health/health.ts";
import type { UserId } from "@/ids.ts";
import type { Quest } from "@/quests/store.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

// The panel beside a quest. It shows a shortcut to the running Timer and
// tabs for Quest, Fight and Timer, with Essay tools first beside an essay.
// Quest status controls show on the quest's own pages. Life stays Active.
// With show, the panel opens on that tab.
function QuestPanel({
  quest,
  people,
  account,
  essay,
  activity,
  onList,
  show,
}: {
  readonly quest: Pick<
    Quest,
    "id" | "life" | "name" | "status" | "statusRevision"
  >;
  readonly account: UserId;
  // How many are in the quest, the owner included.
  readonly people: number;
  readonly essay?:
    | { readonly address: EssayAddress; readonly view: EssayToolsView }
    | undefined;
  readonly activity: Activity;
  // Whether one of the quest's lists is open beside the panel.
  readonly onList: boolean;
  readonly show?: "fight" | undefined;
}): JSX.Element {
  let essayTools: JSX.Element | undefined;
  if (essay !== undefined) {
    essayTools = <EssayTools {...essay} />;
  }
  return (
    <>
      <QuestPanelTimeLeft account={account} questId={quest.id} />
      <QuestPanelTabs
        show={show}
        pages={{
          essay: essayTools,
          quest: (
            <>
              <Link
                href={`/quests/${quest.id}?section=members`}
                className="grid min-h-(--target-size) grid-cols-control-row items-center gap-3 rounded-control border border-line/70 bg-surface/50 px-3 py-2 no-underline hover:border-primary"
              >
                <Icon name="people" className="shrink-0 text-primary" />
                <span className="grid min-w-0">
                  <span className="font-heading font-semibold">
                    {QUEST_MEMBERS_COPY.heading}
                  </span>{" "}
                  <span className="text-muted text-xs">
                    {QUEST_OVERVIEW_COPY.membersHint(people)}
                  </span>
                </span>
                <Icon className="shrink-0 text-muted" name="chevron-right" />
              </Link>
              {!(quest.life || onList) && (
                <section
                  aria-label={QUEST_OVERVIEW_COPY.status}
                  className="mt-3 grid gap-2 [&_form:has(>[name=fromStatus])]:grid [&_form:has(>[name=fromStatus])]:auto-cols-fr [&_form:has(>[name=fromStatus])]:grid-flow-col [&_form:has(>[name=fromStatus])]:gap-2"
                >
                  <QuestStatusControls quest={quest} />
                </section>
              )}
            </>
          ),
          fight: (
            <FightCard quest={quest.id} view={fightView(activity, quest)} />
          ),
          timer: <QuestTimer account={account} questId={quest.id} />,
        }}
      />
    </>
  );
}

export { QuestPanel };
