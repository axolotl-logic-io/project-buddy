// For browser tests of pages that show experience: a stand-in for
// src/server/writes/experience/experience-store.ts, which a test file mounts with
//   vi.mock("@/server/writes/experience/experience-store.ts", () => import("../experience/experience-store-test-kit.ts"));
// Every user stands at MABEL_EXPERIENCE: counts in each event, partway
// through a circle.

import { vi } from "vitest";
import type * as store from "@/server/writes/experience/experience-store.ts";
import {
  type Experience,
  experienceOf,
} from "@/shared/domain/experience/experience.ts";

const MABEL_EXPERIENCE: Experience = experienceOf({
  adding: 17,
  "checking-off": 7,
  writing: 2,
  slaying: 0,
});

const readExperience = vi.fn<typeof store.readExperience>(() =>
  Promise.resolve(MABEL_EXPERIENCE),
);

export { MABEL_EXPERIENCE, readExperience };
