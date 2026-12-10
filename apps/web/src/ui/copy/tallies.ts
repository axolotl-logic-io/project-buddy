// The counter cards of a tally list in a quest.
export const TALLIES_COPY = {
  today: "Today",
  total: "Total",
  // A tally's last seven days, for screen readers.
  recentDays: "Last seven days",
  day: (weekday: string, date: string, total: string): string =>
    `${weekday} ${date}: ${total}`,
  increment: "Increment",
  incrementBy: (tally: string): string => `Amount to add to ${tally}`,
  add: "Add",
  editToday: "Edit today",
  todayTotal: (tally: string): string => `Today’s total for ${tally}`,
  save: "Save",
  cancel: "Cancel",
  saved: "Count saved.",
  problems: {
    "invalid-amount":
      "Enter a number with at most 12 digits before the decimal point and 6 after it.",
    missing: "This imprint is unavailable.",
    "out-of-range": "Only the last seven days can be changed.",
    "too-large": "That would make the day’s total too large.",
  },
} as const;
