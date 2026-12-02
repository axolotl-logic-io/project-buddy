import {
  type BrowserContext,
  expect,
  type Page,
  type PlaywrightTestOptions,
} from "@playwright/test";
import { HTTP_STATUS } from "@/http-status.ts";
import {
  APPEARANCE_PREFERENCE_PATH,
  MODE_ATTRIBUTE,
} from "@/themes/theme-choice.ts";
import { DEFAULT_THEME_CHOICE, type ThemeMode } from "@/themes/themes.ts";
import { requireTestCondition } from "../test-condition.ts";
import { test as base } from "./fixtures.ts";

interface AccessibilityFixtures {
  readonly themeMode: ThemeMode;
  readonly auditedAppearance: undefined;
}

interface AppearanceDependencies
  extends Pick<PlaywrightTestOptions, "baseURL"> {
  readonly context: BrowserContext;
  readonly page: Page;
  readonly themeMode: ThemeMode;
}

// Set the appearance for this test's browser and verify that the audited
// document actually used it. The default browser context owns the cookie.
async function useAuditedAppearance(
  { baseURL, context, page, themeMode }: AppearanceDependencies,
  use: (value: undefined) => Promise<void>,
): Promise<void> {
  requireTestCondition(
    baseURL !== undefined,
    "The appearance cookie needs the site's base URL",
  );
  const response = await context.request.put(APPEARANCE_PREFERENCE_PATH, {
    headers: { origin: baseURL },
    data: { ...DEFAULT_THEME_CHOICE, mode: themeMode },
  });
  expect(response.status()).toBe(HTTP_STATUS.noContent);

  await use(undefined);

  await expect
    .poll(() =>
      page.evaluate(
        (attribute) => document.documentElement.getAttribute(attribute),
        MODE_ATTRIBUTE,
      ),
    )
    .toBe(themeMode);
}

const test = base.extend<AccessibilityFixtures>({
  themeMode: [DEFAULT_THEME_CHOICE.mode, { option: true }],
  auditedAppearance: [useAuditedAppearance, { auto: true }],
});

export { test };
