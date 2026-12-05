import { MAX_HEALTH } from "@/health/health.ts";
import { formatCount } from "./count.ts";

// The user's health and experience as two bars, on Home and the Activity
// Log, and the changes recorded in the log.
export const HEALTH_COPY = {
  // The two bars' accessible name.
  heading: "Health and experience",
  health: "Health",
  // After the health, as in "75 / 100".
  outOf: `/ ${formatCount(MAX_HEALTH)}`,
  circle: (circle: number): string => `Circle ${formatCount(circle)}`,
  experienceUnit: "experience",
  // Under the bars: the circle's title, the experience the next circle
  // needs, and the link to Profile.
  standing: (title: string, needed: number, next: number): string =>
    `${title} · ${formatCount(needed)} experience to circle ${formatCount(next)} ·`,
  profileLink: "Profile",
  logLink: "Activity Log",
  // A change of health or experience, as in "+3", "−6" or "0".
  change: (amount: number): string => {
    if (amount > 0) {
      return `+${formatCount(amount)}`;
    }
    if (amount < 0) {
      return `−${formatCount(-amount)}`;
    }
    return "0";
  },
  taskList: (tasks: readonly string[]): string => tasks.join(", "),
} as const;
