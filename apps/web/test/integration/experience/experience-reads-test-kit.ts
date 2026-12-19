// For browser tests of pages that show experience: a stand-in for
// src/server/reads/experience/experience-reads.ts. A test file mounts it with
//   vi.mock("@/server/reads/experience/experience-reads.ts", () => import("../experience/experience-reads-test-kit.ts"));
// It answers from the same experience as experience-store-test-kit.ts.

import { vi } from "vitest";
import type * as reads from "@/server/reads/experience/experience-reads.ts";
import { readExperience } from "./experience-store-test-kit.ts";

const readFeedbackTotals = vi.fn<typeof reads.readFeedbackTotals>(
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

export { readFeedbackTotals };
