"use client";

import type { Route } from "next";
import Link from "next/link";
import { type JSX, use } from "react";
import { QuestPanelNavigationContext } from "@/components/quest-panel-navigation-context.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";

// The quest's next task in its panel, marked as on its list, as a link to
// the task list that holds it. A quest with no open task shows that.
function QuestPanelNextTask({
  task,
}: {
  readonly task: { readonly text: string; readonly href: Route } | undefined;
}): JSX.Element {
  const follow = use(QuestPanelNavigationContext);
  return (
    <section
      aria-label={QUEST_SIDEBAR_COPY.nextTask}
      className="quest-panel-next"
    >
      <span
        aria-label={QUEST_SIDEBAR_COPY.nextTask}
        className="next-task-mark"
        role="img"
      />
      <span className="grid min-w-0">
        <span className="quest-panel-next-label">
          {QUEST_SIDEBAR_COPY.nextTask}
        </span>
        {task !== undefined && (
          <Link
            className="quest-panel-next-task text-link"
            href={task.href}
            onNavigate={follow}
          >
            {task.text}
          </Link>
        )}
        {task === undefined && (
          <span className="quest-panel-next-none">
            {QUEST_SIDEBAR_COPY.noNextTask}
          </span>
        )}
      </span>
    </section>
  );
}

export { QuestPanelNextTask };
