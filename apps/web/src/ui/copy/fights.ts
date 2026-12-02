const FIGHTS_COPY = {
  heading: "Home fight",
  questHeading: "Quest fight",
  questFights: "Quest fights",
  questSummary: (monster: string, left: number, total: number): string =>
    `${monster} · ${left} of ${total} hit points`,
  defeated: (monster: string): string => `The ${monster} defeated you.`,
  inactive: "Restore the quest to start a fight.",
  questNoTasks: "Make a task recurring in this quest to start a fight.",
  choose: "Fight a monster",
  fight: "Fight",
  fightMonster: (monster: string): string => `Fight ${monster}`,
  close: "Close",
  attack: (power: number): string => `Attack ${power}`,
  hitPoints: (total: number): string => `${total} hit points`,
  hitPointsLeft: (left: number, total: number): string =>
    `${left} of ${total} hit points`,
  meter: (monster: string): string => `${monster}’s hit points`,
  circle: (circle: number): string => `Circle ${circle}`,
  scope: (label: string, count: number): string => {
    if (count === 1) {
      return `Your ${label} covers 1 recurring task.`;
    }
    return `Your ${label} covers ${count} recurring tasks.`;
  },
  scopePreview: (label: string, count: number): string => {
    if (count === 1) {
      return `No monster yet. Your ${label} would cover 1 recurring task.`;
    }
    return `No monster yet. Your ${label} would cover ${count} recurring tasks.`;
  },
  noTasks: "Make a task recurring in an Active quest to start a fight.",
  noHealth: "Heal by checking off one-off tasks to start a fight.",
  tonight: "Tonight: ",
  noStake: "No damage at stake tonight.",
  stake: " not done yet, so ",
  atMidnight: " at midnight",
  healthAtStake: (amount: number): string => `−${amount} health`,
  comma: ", ",
  and: " and ",
  flee: "Flee",
  fled: (monster: string): string => `You fled from the ${monster}.`,
  fleeUndone: "Flee undone.",
  unavailable: "The fight changed or is unavailable. Try again.",
} as const;

export { FIGHTS_COPY };
