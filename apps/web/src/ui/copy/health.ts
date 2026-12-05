import { MAX_HEALTH } from "@/health/health.ts";
import { formatCount } from "./count.ts";

// The user's health and experience as two bars, on Home and the Activity
// Log, and Home's Today card, whose two lines say today's damage and
// healing and open the Activity Log.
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
  todayHeading: "Today",
  logLink: "Activity Log",
  // The Today card's lines, by their accessible name.
  todayLabel: "Health today",
  // The start of each line, before the tasks it names in bold.
  damage: (amount: number, monsters: readonly string[]): string => {
    if (amount === 0) {
      return "No damage from missed tasks";
    }
    return `${monsters.join(", ")} hit you for `;
  },
  healing: (amount: number): string => {
    if (amount === 0) {
      return "No healing yet. Check off a recurring task to heal.";
    }
    return `Healed ${formatCount(amount)} health from tasks: `;
  },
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
