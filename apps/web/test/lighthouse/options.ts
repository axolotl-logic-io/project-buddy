import { z } from "zod";

const DEFAULT_SAMPLES = 3;

const SIGNED_OUT_PAGE = z.enum(["login", "signup", "credits"]);
const PAGE = z.enum([
  ...SIGNED_OUT_PAGE.options,
  "home",
  "quests",
  "overview",
  "grimoire",
  "rite",
  "activity-log",
  "badlands",
  "timer",
  "profile",
  "settings",
]);
const ACTION = z.enum([
  "check-off-task",
  "undo-task-check-off",
  "increment-tally",
  "quick-add-task",
  "start-performance",
  "send-performance-message",
  "start-timer",
  "start-quest",
]);
const PROFILE = z.enum(["desktop", "phone"]);
const CATEGORY = z.enum([
  "performance",
  "accessibility",
  "best-practices",
  "seo",
]);
const OPTIONS = z.object({
  page: PAGE.optional(),
  action: ACTION.optional(),
  category: CATEGORY.or(z.literal("all")).default("all"),
  profile: PROFILE.optional(),
  samples: z.coerce.number().int().positive().optional(),
  compare: z.string().min(1).optional(),
});
const RUN = OPTIONS.extend({
  directory: z.string().min(1),
  samples: z.number().int().positive(),
});

function defaultSampleCount(category: RunCategory): 1 | 3 {
  if (category === "performance") {
    return 1;
  }
  return DEFAULT_SAMPLES;
}

type ActionName = z.infer<typeof ACTION>;
type PageName = z.infer<typeof PAGE>;
type Profile = z.infer<typeof PROFILE>;
type RunCategory = z.infer<typeof OPTIONS>["category"];

export type { ActionName, PageName, Profile, RunCategory };
export {
  ACTION,
  CATEGORY,
  defaultSampleCount,
  OPTIONS,
  PAGE,
  PROFILE,
  RUN,
  SIGNED_OUT_PAGE,
};
