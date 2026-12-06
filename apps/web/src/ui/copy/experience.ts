import type { Event, RecordedEventKind } from "@/experience/experience.ts";
import { formatAmount, formatCount } from "./count.ts";

// Home's experience strip and Profile's experience card and Events:
// the user's circle and its title, their experience, and their event counts.
export const EXPERIENCE_COPY = {
  // The experience card's accessible name.
  heading: "Experience",
  circle: (circle: number, title: string): string =>
    `Circle ${formatCount(circle)} · ${title}`,
  // The card's ring says "Circle" above the circle's number.
  circleLabel: "Circle",
  experience: (experience: number): string =>
    `${formatCount(experience)} experience`,
  toNext: (needed: number, next: number): string =>
    `${formatCount(needed)} to circle ${formatCount(next)}`,
  // The card's progress bar, by its accessible name.
  progressLabel: (next: number): string =>
    `Progress to circle ${formatCount(next)}`,
  nextTitle: (title: string, circle: number): string =>
    `${title} awaits at circle ${formatCount(circle)}`,
  eventsLabel: "Events",
  events: {
    adding: "Adding",
    "checking-off": "Checking off",
    "completing-quests": "Completing quests",
    writing: "Writing",
    slaying: "Slaying",
  } satisfies Record<Event, string>,
  eventUnit: (counts: number): "event" | "events" => {
    if (counts === 1) {
      return "event";
    }
    return "events";
  },
  // The experience an event's counts are worth, on its tile.
  worth: (experience: number): string =>
    `+${formatCount(experience)} experience`,
  healthRestored: (health: number): string => `+${formatCount(health)} health`,
  damageDealt: (damage: number): string =>
    `${formatAmount(damage)} damage dealt`,
  // A gain that reaches a new circle, with that circle's title.
  circleReached: (circle: number, title: string): string =>
    `Reached Circle ${formatCount(circle)} · ${title}`,
  slew: (monster: string): string => `Slew the ${monster}`,
  // The first thing to do in each event, for an untried event's tile.
  firstSteps: {
    adding: "Add your first list item",
    "checking-off": "Check off your first task",
    "completing-quests": "Complete your first quest",
    writing: "Write your first hundred words in an essay today",
  } satisfies Record<RecordedEventKind, string>,
  untriedSlaying:
    "Not yet tried. Slay your first monster for experience equal to its hit points.",
  // What an event with no counts says: its first step (from firstSteps)
  // and what that first event is worth.
  untried: (firstStep: string, worth: number): string =>
    `Not yet tried. ${firstStep} for +${formatCount(worth)}.`,
} as const;
