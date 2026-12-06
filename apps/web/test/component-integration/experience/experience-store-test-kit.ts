// For browser tests of pages that show experience: a stand-in for
// src/experience/experience-store.ts, which a test file mounts with
//   vi.mock("@/experience/experience-store.ts", () => import("../experience/experience-store-test-kit.ts"));
// Every user stands at MABEL_EXPERIENCE: counts in each event, partway
// through a circle.

import { vi } from "vitest";
import { type Experience, experienceOf } from "@/experience/experience.ts";
import type * as store from "@/experience/experience-store.ts";

const MABEL_EXPERIENCE: Experience = experienceOf({
  adding: 17,
  "checking-off": 7,
  "completing-quests": 1,
  writing: 2,
  slaying: 0,
});

const readExperience = vi.fn<typeof store.readExperience>(() =>
  Promise.resolve(MABEL_EXPERIENCE),
);

const readFeedbackTotals = vi.fn<typeof store.readFeedbackTotals>(
  async (user) => {
    const experience = await readExperience(user);
    return {
      experience: experience.experience,
      checkOffs: experience.counts["checking-off"],
      wordSaves: 0,
      healing: 0,
      damage: [],
      slain: [],
    };
  },
);

export { MABEL_EXPERIENCE, readExperience, readFeedbackTotals };
