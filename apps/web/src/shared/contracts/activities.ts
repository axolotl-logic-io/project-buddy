import { z } from "zod";
import type { GrimoireId } from "@/shared/domain/ids.ts";

const ACTIVITY_COLORS = [0, 1, 2] as const;
const ACTIVITY_COLOR = z.literal(ACTIVITY_COLORS);
const MAX_ACTIVITY_NAME_LENGTH = 80;
const SUNDAY = 0;
const SATURDAY = 6;
const ACTIVITY = z.object({
  id: z.string(),
  name: z.string(),
  start: z.iso.date(),
  end: z.iso.date(),
  days: z.array(z.number().int().min(SUNDAY).max(SATURDAY)),
  color: ACTIVITY_COLOR,
  passageIds: z.array(z.string()),
  taskIds: z.array(z.string()),
});
type Activity = z.infer<typeof ACTIVITY>;
type ActivityActionResult =
  | { readonly kind: "saved" }
  | { readonly kind: "problem"; readonly text: string };

interface ActivityChoice {
  readonly id: string;
  readonly name: string;
  readonly grimoire: string;
  readonly tasks: readonly { readonly id: string; readonly text: string }[];
}

interface ActivityTask {
  readonly id: string;
  readonly text: string;
  readonly checkedOff: boolean;
  readonly passage: string;
  readonly grimoire: string;
  readonly questId: GrimoireId;
  readonly listId: string;
}

interface TodayActivity {
  readonly id: string;
  readonly name: string;
  readonly color: Activity["color"];
  readonly tasks: readonly ActivityTask[];
}

function activityColor(count: number): z.infer<typeof ACTIVITY_COLOR> {
  return ACTIVITY_COLORS[count % ACTIVITY_COLORS.length] ?? ACTIVITY_COLORS[0];
}

function activityMatchesDay(
  activity: Pick<Activity, "start" | "end" | "days">,
  day: string,
): boolean {
  const date = new Date(`${day}T00:00:00.000Z`);
  return (
    activity.start <= day &&
    day <= activity.end &&
    activity.days.includes(date.getUTCDay())
  );
}

export type {
  Activity,
  ActivityActionResult,
  ActivityChoice,
  ActivityTask,
  TodayActivity,
};
export {
  ACTIVITY,
  ACTIVITY_COLOR,
  activityColor,
  activityMatchesDay,
  MAX_ACTIVITY_NAME_LENGTH,
};
