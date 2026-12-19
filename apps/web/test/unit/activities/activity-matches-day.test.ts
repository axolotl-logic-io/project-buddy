import { describe, expect, test } from "vitest";
import { activityMatchesDay } from "@/shared/contracts/activities.ts";

describe("activity date and weekday matching", () => {
  test("matches inclusive dates only on selected Sunday based weekdays", () => {
    const saturday = 6;
    const activity = {
      start: "2026-12-20",
      end: "2026-12-26",
      days: [0, 2, saturday],
    };

    expect(activityMatchesDay(activity, "2026-12-20")).toBe(true);
    expect(activityMatchesDay(activity, "2026-12-22")).toBe(true);
    expect(activityMatchesDay(activity, "2026-12-26")).toBe(true);
    expect(activityMatchesDay(activity, "2026-12-21")).toBe(false);
    expect(activityMatchesDay(activity, "2026-12-19")).toBe(false);
    expect(activityMatchesDay(activity, "2026-12-27")).toBe(false);
  });
});
