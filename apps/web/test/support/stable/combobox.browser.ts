import { type Locator, page } from "vitest/browser";
import { named } from "./named.ts";

async function chooseOption(field: Locator, label: string): Promise<void> {
  await field.click();
  await field.fill(label);
  await page.getByRole(...named("option", label)).click();
}

export { chooseOption };
