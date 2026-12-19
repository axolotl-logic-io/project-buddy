import { afterEach, beforeEach } from "vitest";
import {
  THEME_ATTRIBUTE,
  TIMER_FACE_ATTRIBUTE,
  themeAttributes,
} from "@/shared/presentation/themes/theme-choice.ts";
import {
  DEFAULT_THEME,
  type Theme,
} from "@/shared/presentation/themes/themes.ts";

let htmlClasses: string | null;
let bodyClasses: string | null;
let appliedTheme: string | null;
let appliedTimerFace: string | null;

beforeEach(() => {
  htmlClasses = document.documentElement.getAttribute("class");
  bodyClasses = document.body.getAttribute("class");
  appliedTheme = document.documentElement.getAttribute(THEME_ATTRIBUTE);
  appliedTimerFace =
    document.documentElement.getAttribute(TIMER_FACE_ATTRIBUTE);
});

function restoreAttribute(
  element: Element,
  name: string,
  value: string | null,
): void {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

afterEach(() => {
  restoreAttribute(document.documentElement, "class", htmlClasses);
  restoreAttribute(document.body, "class", bodyClasses);
  restoreAttribute(document.documentElement, THEME_ATTRIBUTE, appliedTheme);
  restoreAttribute(
    document.documentElement,
    TIMER_FACE_ATTRIBUTE,
    appliedTimerFace,
  );
});

function applyTheme(theme: Theme = DEFAULT_THEME): void {
  for (const [name, value] of Object.entries(themeAttributes(theme))) {
    document.documentElement.setAttribute(name, value);
  }
}

export { applyTheme };
