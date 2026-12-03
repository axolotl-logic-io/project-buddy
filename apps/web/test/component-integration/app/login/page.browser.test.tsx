import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import LoginPage from "@/app/(stream)/(site)/login/page.tsx";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { named } from "../../../support/stable/named.ts";

vi.mock(import("@/app/(stream)/(site)/login/actions.ts"), () => ({
  requestSignInLinkAction:
    vi.fn<
      typeof import("@/app/(stream)/(site)/login/actions.ts").requestSignInLinkAction
    >(),
}));

describe("sign-in page", () => {
  test("new users can reach sign-up from the login page", {
    tags: ["navigation-context"],
  }, async () => {
    await render(<LoginPage />);

    await expect
      .element(page.getByText(LOGIN_COPY.signUpPrompt, { exact: false }))
      .toBeVisible();
    await expect
      .element(page.getByRole(...named("link", LOGIN_COPY.signUpLink)))
      .toHaveAttribute("href", "/signup");
  });
});
