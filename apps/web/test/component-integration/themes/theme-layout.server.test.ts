import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import StreamLayout from "@/app/(stream)/layout.tsx";
import { SiteDocument } from "@/app/site-document.tsx";
import { middleware } from "@/middleware.ts";
import { readSavedThemeChoice } from "@/themes/saved-theme-choice.ts";
import {
  parseThemeChoiceCookie,
  SAVED_THEME_SCRIPT,
  THEME_COOKIE_NAME,
} from "@/themes/theme-choice.ts";
import { DEFAULT_THEME_CHOICE, THEME_MODES } from "@/themes/themes.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  requestWithSession,
  signIn,
  signOut,
} from "../test-database/session-test-kit.ts";

vi.mock(import("next/font/local"), () => ({
  default: (): {
    className: string;
    style: { fontFamily: string };
    variable: string;
  } => ({
    className: "",
    style: { fontFamily: "sans-serif" },
    variable: "",
  }),
}));

const SITE = "http://localhost";
const FONT_PRELOAD = /(?:^|;)\s*as=font\b/u;

// The proxy's response to a request for path from this browser, with its
// cookies.
function visit(path: string): Promise<Response> {
  return middleware(new NextRequest(requestWithSession(`${SITE}${path}`)));
}

describe("use_case_choose_theme", () => {
  test.each(THEME_MODES)("the %s choice survives signing out", async (mode) => {
    await signIn(await testUser());

    (await cookies()).set({
      name: THEME_COOKIE_NAME,
      value: `parchment.${mode}`,
    });

    expect((await visit("/quests")).headers.get("link") ?? "").not.toMatch(
      FONT_PRELOAD,
    );

    signOut();

    expect(
      parseThemeChoiceCookie((await cookies()).get(THEME_COOKIE_NAME)?.value),
    ).toStrictEqual({
      theme: DEFAULT_THEME_CHOICE.theme,
      mode,
    });

    expect((await visit("/quests")).headers.get("location")).toBe(
      `${SITE}/login`,
    );
    await expect(completePageHtml()).resolves.toContain(`data-mode="${mode}"`);
    expect((await visit("/login")).headers.get("link") ?? "").not.toMatch(
      FONT_PRELOAD,
    );
  });
});

// A complete page's first HTML, for a browser without scripting, in the
// appearance it saved.
async function completePageHtml(): Promise<string> {
  return renderToStaticMarkup(
    SiteDocument({
      appearance: await readSavedThemeChoice(),
      children: createElement("p"),
    }),
  );
}

describe("theme layout", () => {
  test("uses the default appearance without a cookie", async () => {
    await expect(completePageHtml()).resolves.toMatch(
      '<html data-theme="parchment" data-mode="light"',
    );
  });

  test.each([
    { value: "parchment.light", mode: "light" },
    { value: "parchment.dark", mode: "dark" },
    { value: "parchment.soot-brass", mode: "soot-brass" },
    { value: "parchment.system", mode: "light" },
    { value: "unknown.unknown", mode: "light" },
    { value: "gravy-falls.dark", mode: "dark" },
    { value: "ghost-hasslers.dark", mode: "dark" },
    { value: "ay-liens.dark", mode: "dark" },
  ])(
    "renders $value in a complete page's first HTML",
    async ({ value, mode }) => {
      (await cookies()).set({ name: THEME_COOKIE_NAME, value });

      await expect(completePageHtml()).resolves.toMatch(
        `<html data-theme="parchment" data-mode="${mode}"`,
      );
    },
  );

  test("a streamed page's root layout reads no cookie, and applies the saved appearance before its first paint", async () => {
    (await cookies()).set({ name: THEME_COOKIE_NAME, value: "parchment.dark" });
    const html = renderToStaticMarkup(
      StreamLayout({ children: createElement("p") }),
    );

    expect(html).toMatch('<html data-theme="parchment" data-mode="light"');

    const head = html.slice(0, html.indexOf("<body"));

    expect(head).toContain(`<script>${SAVED_THEME_SCRIPT}</script>`);
  });
});
