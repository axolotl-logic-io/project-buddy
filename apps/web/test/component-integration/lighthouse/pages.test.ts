// Every signed-in page is one of the pages the stay-still system test and
// the Lighthouse runs open, unless UNMEASURED says why not. A new page under
// the workspace fails here until it is added to PAGE or listed below.
import { describe, expect, test } from "vitest";
import { PAGE, SIGNED_OUT_PAGE } from "../../lighthouse/options.ts";
import { lighthousePages, type Seed } from "../../lighthouse/pages.ts";

// The site's page files, by path from the site's folder.
const PAGE_FILES = Object.keys(
  import.meta.glob("/src/app/**/page.tsx", { eager: false }),
);
const WORKSPACE = "/src/app/(stream)/(site)/(workspace)/";
const PAGE_FILE = "page.tsx";
const GROUP = /^\(.+\)$/u;
const DYNAMIC = /^\[[^.\]][^\]]*\]$/u;
const CATCH_ALL = /^\[\.\.\.[^\]]+\]$/u;

// Signed-in pages no link change measures, by route, and why.
const UNMEASURED: Readonly<Record<string, string>> = {
  "timer/[work]/[break]/[start]":
    "The running timer, which Start on the Timer opens: the start-timer action measures that change.",
  "timer/[...invalid]":
    "Recovery for a broken timer link, which no link on the site leads to.",
};

// Any values: the checks read only the shape of each page's address.
const SEED: Seed = {
  questId: "quest",
  quest: "Quest",
  task: "Task",
  checkedOff: "Checked off",
  riteId: "rite",
  rite: "Rite",
};

// Each signed-in route by its folders, without route groups, such as
// "quests/[questId]"; Home is "".
function workspaceRoutes(): string[] {
  return PAGE_FILES.filter((file) => file.startsWith(WORKSPACE))
    .map((file) =>
      file
        .slice(WORKSPACE.length)
        .split("/")
        .filter((segment) => segment !== PAGE_FILE && !GROUP.test(segment))
        .join("/"),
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

function signedInAddresses(): string[] {
  const pages = lighthousePages(SEED);
  return PAGE.options
    .filter((name) => !SIGNED_OUT_PAGE.safeParse(name).success)
    .map((name) => pages[name].path);
}

describe("the measured pages", () => {
  test("include every signed-in page or say why not", () => {
    const addresses = signedInAddresses();
    const missing = workspaceRoutes().filter(
      (route) =>
        !(
          Object.hasOwn(UNMEASURED, route) ||
          addresses.some((address) => serves(route, address))
        ),
    );

    expect(missing).toStrictEqual([]);
  });

  test("leave out only signed-in pages that none of them opens", () => {
    const routes = workspaceRoutes();
    const addresses = signedInAddresses();
    const stale = Object.keys(UNMEASURED).filter(
      (route) =>
        !routes.includes(route) ||
        addresses.some((address) => serves(route, address)),
    );

    expect(stale).toStrictEqual([]);
  });

  test("open a signed-in page for each signed-in name", () => {
    const routes = workspaceRoutes();
    const strays = signedInAddresses().filter(
      (address) => !routes.some((route) => serves(route, address)),
    );

    expect(strays).toStrictEqual([]);
  });
});
