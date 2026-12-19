import addonA11y from "@storybook/addon-a11y";
import addonDocs from "@storybook/addon-docs";
import addonVitest from "@storybook/addon-vitest";
import { definePreview } from "@storybook/nextjs-vite";
import type { PartialStoryFn, StoryContext } from "storybook/internal/csf";
import {
  DEFAULT_THEME,
  findTheme,
  THEMES,
} from "@/shared/presentation/themes/themes.ts";
import { ThemedStory } from "./themed-story.tsx";
import "../src/app/globals.css";

function readThemeGlobal(globals: Record<string, unknown>): string | undefined {
  const value = new Map(Object.entries(globals)).get("theme");
  if (typeof value === "string") {
    return value;
  }
  return undefined;
}

export default definePreview({
  addons: [addonA11y(), addonDocs(), addonVitest()],
  initialGlobals: { theme: DEFAULT_THEME },
  globalTypes: {
    theme: {
      description: "Application theme",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: [...THEMES],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story: PartialStoryFn, context: StoryContext) => {
      const theme =
        findTheme(readThemeGlobal(context.globals)) ?? DEFAULT_THEME;
      return (
        <ThemedStory theme={theme}>
          <Story />
        </ThemedStory>
      );
    },
  ],
  parameters: {
    a11y: { test: "error" },
    nextjs: { appDirectory: true },
    controls: {
      matchers: {
        color: /(?:background|color)$/iu,
        date: /Date$/u,
      },
    },
    viewport: {
      options: {
        phone: {
          name: "Phone (320 px)",
          styles: { width: "320px", height: "720px" },
        },
        desktop: {
          name: "Desktop",
          styles: { width: "1280px", height: "900px" },
        },
      },
    },
  },
});
