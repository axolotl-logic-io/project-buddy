import Link from "next/link";
import type { JSX } from "react";
import { EssayToolTabs } from "@/components/essay/essay-tool-tabs.tsx";
import { EssayTools } from "@/components/essay/essay-tools.tsx";
import { FightCard } from "@/components/fight-card.tsx";
import { QuestPanelNextTask } from "@/components/quest-panel-next-task.tsx";
import { QuestStatusControls } from "@/components/quest-status-controls.tsx";
import { QuestTimer } from "@/components/timer/quest-timer.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { EssayAddress } from "@/essays/essay-store.ts";
import type { EssayToolsView } from "@/essays/essay-words.ts";
import { fightView } from "@/fights/fight-view.ts";
import type { Activity } from "@/health/health.ts";
import type { UserId } from "@/ids.ts";
import type { OpenTask } from "@/lists/list-item-store.ts";
import type { Quest } from "@/quests/store.ts";
import { QUEST_MEMBERS_COPY } from "@/ui/copy/quest-members.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// The panel beside a quest: a link to its Members, with how many are in
// it, its next task, then the Fight card, Complete and Abandon or Restore
// quest, and the Timer. Those status controls show only on the quest itself,
// not beside one of its lists, and never on Life, since it stays Active.
// Beside an Essay, the Essay tools, the Timer and the rest each get a tab.
function QuestPanel({
  quest,
  people,
  account,
  essay,
  activity,
  nextTask,
  onList,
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
  // The quest's next task and its task list, if it has an open task.
  readonly nextTask: OpenTask | undefined;
  // Whether one of the quest's lists is open beside the panel.
  readonly onList: boolean;
}): JSX.Element {
  let next: Parameters<typeof QuestPanelNextTask>[0]["task"];
  if (nextTask !== undefined) {
    next = {
      text: nextTask.text,
      href: `/quests/${quest.id}?section=${nextTask.listId}`,
    };
  }
  const controls = (
    <>
      <Link
        href={`/quests/${quest.id}?section=members`}
        className="quest-panel-members"
      >
        <Icon name="people" className="quest-panel-members-icon" />
        <span className="grid min-w-0">
          <span className="quest-panel-members-name">
            {QUEST_MEMBERS_COPY.heading}
          </span>{" "}
          <span className="quest-panel-members-hint">
            {QUEST_OVERVIEW_COPY.membersHint(people)}
          </span>
        </span>
        <Icon name="chevron-right" />
      </Link>
      <QuestPanelNextTask task={next} />
      <FightCard quest={quest.id} view={fightView(activity, quest)} />
      {!(quest.life || onList) && (
        <section
          aria-label={QUEST_OVERVIEW_COPY.status}
          className="quest-panel-status"
        >
          <QuestStatusControls quest={quest} />
        </section>
      )}
    </>
  );
  if (essay !== undefined) {
    return (
      <EssayToolTabs
        essay={<EssayTools {...essay} />}
        timer={<QuestTimer account={account} questId={quest.id} />}
        quest={controls}
      />
    );
  }
  return (
    <>
      {controls}
      <section aria-label={TIMER_COPY.heading} className="quest-panel-timer">
        <h3 className="quest-panel-label">
          <Icon name="hourglass" />
          {TIMER_COPY.heading}
        </h3>
        <QuestTimer account={account} questId={quest.id} />
      </section>
    </>
  );
}

export { QuestPanel };
