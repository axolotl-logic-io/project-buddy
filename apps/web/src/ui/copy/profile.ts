import { pageTitle } from "@/ui/copy/site.ts";
import { formatCount } from "./count.ts";

// The Profile page, and the site panel's link to it.
export const PROFILE_COPY = {
  title: pageTitle("Profile"),
  headerLink: "Profile",
  heading: "Profile",
  bestiary: "Bestiary",
  mastery: "Mastery",
  mastered: "★ Mastered",
  masteryMeter: (monster: string): string => `${monster} mastery`,
  masteryProgress: (count: number, total: number): string =>
    `${formatCount(count)} of ${formatCount(total)}`,
  monstersSlain: (total: number): string => {
    if (total === 1) {
      return "1 monster slain";
    }
    return `${formatCount(total)} monsters slain`;
  },
  slain: (count: number): string => {
    if (count === 0) {
      return "Not yet slain";
    }
    if (count === 1) {
      return "Slain once";
    }
    return `Slain ${formatCount(count)} times`;
  },
  latestSlaying: "Latest slaying · ",
  slayingPlace: " · ",
  startFightOn: "To start a fight, go to",
  chooseFight: (choose: string): string => `and choose ${choose}.`,
  daysHeading: "Days signed in",
  daysExplanation: "Each day you visit while signed in counts once.",
  daysUnit: (total: number): "day total" | "days total" => {
    if (total === 1) {
      return "day total";
    }
    return "days total";
  },
  daysTracking: (since: string | null): string => {
    if (since === null) {
      return "Tracking starts with your first signed-in visit. Days use UTC; earlier days are not included.";
    }
    return `Tracked since ${since} · Days use UTC. Earlier days are not included.`;
  },
} as const;
