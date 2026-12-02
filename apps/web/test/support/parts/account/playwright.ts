import type { Locator, Page } from "@playwright/test";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { named } from "../../stable/named.ts";

function serverSignOut(page: Page): Locator {
  // The no-script fallback and the hydrated confirmation trigger have the
  // same name. The fallback's native container has no role.
  return page
    .locator("noscript")
    .getByRole(...named("button", ACCOUNT_COPY.signOutEverywhere));
}

export { serverSignOut };
