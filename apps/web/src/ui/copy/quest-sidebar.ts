const QUEST_SIDEBAR_COPY = {
  nextTask: "Next task",
  noNextTask: "No open task",
  // The quest panel's folder tabs.
  tabs: "Quest panel sections",
  tabNames: { essay: "Essay", quest: "Quest", fight: "Fight", timer: "Timer" },
  // Beside the next task while the quest's Timer runs; it opens the Timer
  // tab.
  timeLeft: (phase: string, left: string): string =>
    `Timer: ${phase}, ${left} left`,
};

export { QUEST_SIDEBAR_COPY };
