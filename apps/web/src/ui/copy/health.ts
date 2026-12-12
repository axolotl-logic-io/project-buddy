import { MAX_HEALTH } from "@/health/health.ts";
import { formatCount } from "./count.ts";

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
} as const;
