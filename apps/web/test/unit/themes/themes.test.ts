import { describe, expect, test } from "vitest";
import {
  THEME_ATTRIBUTE,
  TIMER_FACE_ATTRIBUTE,
  themeAttributes,
} from "@/shared/presentation/themes/theme-choice.ts";
import { findTheme } from "@/shared/presentation/themes/themes.ts";

describe("use_case_choose_theme", () => {
  test.for([
    ["soot-brass", "soot-brass"],
    ["ivory-vellum", "ivory-vellum"],
    ["espresso-leather", "espresso-leather"],
    ["parchment.light", undefined],
    ["parchment.soot-brass", undefined],
    ["dark", undefined],
    ["unknown", undefined],
    [undefined, undefined],
  ] as const)("a cookie or Timer link naming %s shows %s", ([saved, theme]) => {
    expect(findTheme(saved)).toBe(theme);
  });

  test.for([
    ["ivory-vellum", "hourglass"],
    ["soot-brass", "dial"],
    ["espresso-leather", "dial"],
  ] as const)(
    "theme attributes for %s declare a %s timer face",
    ([theme, face]) => {
      expect(themeAttributes(theme)).toStrictEqual({
        [THEME_ATTRIBUTE]: theme,
        [TIMER_FACE_ATTRIBUTE]: face,
      });
    },
  );

  test.for([
    ["ivory-vellum", "soot-brass", "dial"],
    ["espresso-leather", "ivory-vellum", "hourglass"],
  ] as const)(
    "a Timer link override from %s to %s uses the override's %s face while keeping the preferred theme",
    ([preferred, override, face]) => {
      expect(themeAttributes(preferred, override)).toStrictEqual({
        [THEME_ATTRIBUTE]: override,
        [TIMER_FACE_ATTRIBUTE]: face,
        "data-preferred-theme": preferred,
      });
    },
  );
});
