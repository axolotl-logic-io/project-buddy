const QUEST_SIDEBAR_COPY = {
  // The quest panel's folder tabs.
  tabs: "Quest panel sections",
  tabNames: { essay: "Essay", quest: "Quest", fight: "Fight", timer: "Timer" },
  // The shortcut to the Timer tab while the Timer runs.
  timeLeft: (phase: string, left: string): string =>
    `Timer: ${phase}, ${left} left`,
};

export { QUEST_SIDEBAR_COPY };
