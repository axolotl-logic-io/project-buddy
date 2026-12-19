// Which sound a gain in experience plays: a chime by the range the gain
// falls in, or a swell for a new circle.
import { describe, expect, test } from "vitest";
import { experienceSound } from "@/client/features/sounds/sound-effects.ts";
import { circleStart } from "@/shared/domain/experience/experience.ts";

// Experience well inside circle 10, so gains up to 20 stay in it.
const CIRCLE = 10;
const INSIDE_A_CIRCLE: number = circleStart(CIRCLE) + 1;
const NEXT_CIRCLE: number = circleStart(CIRCLE + 1);
// Gains at the edges of each range.
const ADDED = 1;
const ADDED_TWICE = 2;
const CHECKED_OFF = 3;
const MOST_IN_MIDDLE = 8;
const COMPLETED = 9;
const LARGE = 20;

describe("the sound for a gain in experience", () => {
  test("is the smallest for less than a check-off is worth", () => {
    expect(experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + ADDED)).toBe(
      "small-gain",
    );
    expect(
      experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + ADDED_TWICE),
    ).toBe("small-gain");
  });

  test("is the middle one from a check-off up to less than a completed quest", () => {
    expect(
      experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + CHECKED_OFF),
    ).toBe("middle-gain");
    expect(
      experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + MOST_IN_MIDDLE),
    ).toBe("middle-gain");
  });

  test("is the fullest from a completed quest's worth", () => {
    expect(experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + COMPLETED)).toBe(
      "large-gain",
    );
    expect(experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE + LARGE)).toBe(
      "large-gain",
    );
  });

  test("is a swell instead when the gain reaches a new circle", () => {
    expect(experienceSound(NEXT_CIRCLE - ADDED, NEXT_CIRCLE)).toBe(
      "circle-reached",
    );
    expect(
      experienceSound(NEXT_CIRCLE - CHECKED_OFF, NEXT_CIRCLE + LARGE),
    ).toBe("circle-reached");
  });

  test("is nothing for experience taken back or unchanged", () => {
    expect(
      experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE - CHECKED_OFF),
    ).toBeUndefined();
    expect(experienceSound(INSIDE_A_CIRCLE, INSIDE_A_CIRCLE)).toBeUndefined();
  });
});
