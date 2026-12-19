// The Lighthouse runs open every page unless UNMEASURED explains its absence.
import { describe, expect, test } from "vitest";
import { PAGE } from "../../lighthouse/options.ts";
import { lighthousePages, type Seed } from "../../lighthouse/pages.ts";

// The site's page files, by path from the site's folder.
const PAGE_FILES = Object.keys(
  import.meta.glob("/src/app/**/page.tsx", { eager: false }),
);
const APP = "/src/app/";
const PAGE_FILE = "page.tsx";
const GROUP = /^\(.+\)$/u;
const DYNAMIC = /^\[[^.\]][^\]]*\]$/u;
const CATCH_ALL = /^\[\.\.\.[^\]]+\]$/u;

// Pages no link change measures, by route, and why.
const UNMEASURED: Readonly<Record<string, string>> = {
  "login/link": "An emailed link opens this page with a one-time token.",
  "timer/[work]/[break]/[start]":
    "A fixed schedule link. The start-timer action measures the running timer.",
  "timer/setup":
    "Start new timer opens the same setup form measured on Timer before the first start.",
  "timer/user/[account]":
    "A public Stream URL comes from a signed-in account's Timer preferences. The signed-out Lighthouse run has no link to this page.",
  "timer/[...invalid]":
    "Recovery for a broken timer link, which no link on the site leads to.",
};

// Any values: the checks read only the shape of each page's address.
const SEED: Seed = {
  questId: "quest",
  quest: "Quest",
  task: "Task",
  activityId: "activity",
  activity: "Activity",
};

// Parallel slots supply parts of a page. The other folders name routes.
function pageRoutes(): string[] {
  return PAGE_FILES.map((file) => file.slice(APP.length).split("/"))
    .filter((parts) => parts.every((part) => !part.startsWith("@")))
    .map((parts) =>
      parts.filter((part) => part !== PAGE_FILE && !GROUP.test(part)).join("/"),
    )
    .sort((a, b) => a.localeCompare(b));
}

// Whether the route serves the address: a [param] matches one segment and a
// [...param] the rest, one segment or more.
function serves(route: string, address: string): boolean {
  const parts = route.split("/").filter((part) => part !== "");
  const segments = address.split("/").filter((segment) => segment !== "");
  for (const [index, part] of parts.entries()) {
    const { [index]: segment } = segments;
    if (segment === undefined) {
      return false;
    }
    if (CATCH_ALL.test(part)) {
      return true;
    }
    if (!DYNAMIC.test(part) && part !== segment) {
      return false;
    }
  }
  return segments.length === parts.length;
}

function measuredAddresses(): string[] {
  const pages = lighthousePages(SEED);
  return PAGE.options.map((name) => pages[name].path);
}

describe("the measured pages", () => {
  test("include every page or say why not", () => {
    const addresses = measuredAddresses();
    const missing = pageRoutes().filter(
      (route) =>
        !(
          Object.hasOwn(UNMEASURED, route) ||
          addresses.some((address) => serves(route, address))
        ),
    );

    expect(missing).toStrictEqual([]);
  });

  test("leave out only pages that none of them opens", () => {
    const routes = pageRoutes();
    const addresses = measuredAddresses();
    const stale = Object.keys(UNMEASURED).filter(
      (route) =>
        !routes.includes(route) ||
        addresses.some((address) => serves(route, address)),
    );

    expect(stale).toStrictEqual([]);
  });

  test("open a page for each measured name", () => {
    const routes = pageRoutes();
    const strays = measuredAddresses().filter(
      (address) => !routes.some((route) => serves(route, address)),
    );

    expect(strays).toStrictEqual([]);
  });
});
