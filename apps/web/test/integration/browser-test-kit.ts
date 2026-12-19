import type { MaterialPixels } from "./components/appearance-material-test-kit.mts";

// For the browser tests (*.browser.test.tsx): the types of the commands
// vitest.config.mts gives them, which run in the test runner, outside the
// page. A browser test calls them through `commands` from vitest/browser.
declare module "vitest/browser" {
  interface BrowserCommands {
    serveAppearancePreference: () => Promise<void>;
    // Whether a page the provider opens now shares the test page's browser.
    sharesBrowserWithNewPage: () => Promise<boolean>;
    // Composite pixels inside a material, excluding rounded transparent edges.
    materialPixels: (selectors: readonly string[]) => Promise<MaterialPixels[]>;
    // Native touch input, in a touch-enabled browser project.
    tap: (selector: string) => Promise<void>;
    // Native upward wheel input over the rendered list.
    wheelUp: () => Promise<void>;
    // Emulates the system preference for reduced motion.
    reduceMotion: (enabled?: boolean) => Promise<void>;
    // Switches the system color scheme the page sees, as
    // prefers-color-scheme reports it.
    emulateColorScheme: (colorScheme: "light" | "dark") => Promise<void>;
    // Switches the forced-colors media feature the page sees.
    emulateForcedColors: (forcedColors: "active" | "none") => Promise<void>;
  }
}
