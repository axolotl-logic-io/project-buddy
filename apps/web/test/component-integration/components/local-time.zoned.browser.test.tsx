// Times show in the zone of her browser, not the server's: the day a rite
// was forgotten ("use_case_view_retirement"), a performance's start ("use_case_open_quest")
// that falls on a different day in New York than in Tokyo. The server
// renders them in UTC, unseen, and hydrating shows the browser's time with
// no mismatch. The browser-<zone> quests in vitest.config.mts run this
// file in each zone, in Chromium and WebKit, each with a locale of its own,
// which the times ignore: they are always in English.

import type { ReactNode } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { page } from "vitest/browser";
import { CopyWithTime } from "@/components/copy-with-time.tsx";
import { LocalTime } from "@/components/local-time.tsx";
import {
  formatTime,
  TIME_SLOT,
  type TimeDetail,
} from "@/components/time-format.ts";
import { DEFAULT_THEME_CHOICE } from "@/themes/themes.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { boxOf, boxOfNow } from "../../support/stable/browser.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

import {
  installThemeFonts,
  loadFonts,
} from "../themes/theme-fonts-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

// 20:16 on October 12 in New York (EDT), October 13 in UTC, and 9:16 the
// next morning in Tokyo: the release sweep's quest, which showed
// "12:16 AM".
const INSTANT = new Date("2026-10-13T00:16:00Z");

// The instant's day and minute as she reads them in a zone.
interface ZoneTimes {
  readonly day: string;
  readonly minute: string;
}

const TIMES_BY_ZONE: Readonly<Record<string, ZoneTimes>> = {
  "America/New_York": {
    day: "Oct 12, 2026",
    minute: "Oct 12, 2026, 08:16 PM",
  },
  "Asia/Tokyo": {
    day: "Oct 13, 2026",
    minute: "Oct 13, 2026, 09:16 AM",
  },
};

// The browser's zone, which the quest running this file set.
function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

// The instant's times in the browser's zone; fails unless it is one of the
// zones the test knows.
function zoneTimes(): ZoneTimes {
  const zone = browserZone();
  const times = TIMES_BY_ZONE[zone];
  if (times === undefined) {
    throw new Error(
      `The browser is in ${zone}, not one of ${Object.keys(TIMES_BY_ZONE).join(", ")}: run this file through a browser-<zone> project`,
    );
  }
  return times;
}

// A time as the server's HTML held it: whether it was hidden, and its text.
interface ServerTime {
  readonly hidden: boolean;
  readonly text: string | null;
}

// The server's time, as its HTML held it before hydrating, and what
// hydrating reported: React's recoverable errors, such as a hydration
// mismatch, and every console error.
interface Hydration {
  readonly serverTime: ServerTime | undefined;
  readonly reservedWidth: number;
  readonly recoverableErrors: unknown[];
  readonly consoleErrors: unknown[][];
}

// The first time in element, if it holds one.
function readTime(): ServerTime | undefined {
  const time = page.getByRole("time", { includeHidden: true }).query();
  if (time === null) {
    return undefined;
  }
  return {
    hidden: getComputedStyle(time).visibility === "hidden",
    text: time.textContent,
  };
}

let root: Root | undefined;
let container: HTMLElement | undefined;

// Renders tree on the server, puts its HTML on the page, and hydrates it,
// as a page's first load does.
function serverRenderThenHydrate(tree: ReactNode): Hydration {
  const recoverableErrors: unknown[] = [];
  const consoleErrors: unknown[][] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    consoleErrors.push(args);
  });
  container = document.createElement("div");
  container.innerHTML = renderToString(tree);
  // Read before hydrating, which changes the element in place.
  document.body.append(container);
  const serverTime = readTime();
  const time = page.getByRole("time", { includeHidden: true }).query();
  let reservedWidth = 0;
  if (time !== null) {
    reservedWidth = boxOfNow(time).width;
  }
  root = hydrateRoot(container, tree, {
    onRecoverableError: (error: unknown): void => {
      recoverableErrors.push(error);
    },
  });
  return {
    serverTime,
    reservedWidth,
    recoverableErrors,
    consoleErrors,
  };
}

// The time the server renders: unseen and in UTC, not in the browser's zone,
// which it cannot know, so the HTML is the same in every zone.
function hiddenServerTime(detail: TimeDetail): ServerTime {
  return { hidden: true, text: formatTime(INSTANT, detail, "UTC") };
}

// Everything hydrating reported, recoverable errors first.
function hydrationErrors({
  recoverableErrors,
  consoleErrors,
}: Hydration): readonly unknown[] {
  return [...recoverableErrors, ...consoleErrors];
}

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

describe("local time formatting", () => {
  beforeAll(installThemeFonts);

  beforeEach(async () => {
    zoneTimes();
    applyTheme(DEFAULT_THEME_CHOICE.theme);
    await loadFonts();
  });

  afterEach(() => {
    root?.unmount();
    container?.remove();
    root = undefined;
    container = undefined;
    vi.restoreAllMocks();
  });

  describe("use_case_view_retirement", () => {
    test(`the day a rite was forgotten shows on her day, in ${browserZone()}`, {
      tags: ["product-outcome"],
    }, async () => {
      const hydration = serverRenderThenHydrate(
        <p>
          <CopyWithTime
            dateTime={INSTANT}
            detail="day"
            text={GRIMOIRE_COPY.forgottenOn(TIME_SLOT)}
          />
        </p>,
      );

      expect(hydration.serverTime, "the server's time").toStrictEqual(
        hiddenServerTime("day"),
      );
      await expect
        .element(page.getByRole("paragraph"))
        .toMatchTextContent(GRIMOIRE_COPY.forgottenOn(zoneTimes().day));
      expect(hydrationErrors(hydration), "hydration errors").toStrictEqual([]);
    });
  });

  // Times are set in the body face with tabular figures, so the
  // placeholder may differ from the local time by a word's width, such as
  // "AM" and "PM": a few pixels, never the room of a character more.
  test("hydrating a time keeps about its reserved width, in the body face", {
    tags: ["visual-pointer"],
  }, async () => {
    const { reservedWidth } = serverRenderThenHydrate(
      <LocalTime dateTime={INSTANT} detail="minute" />,
    );

    await expect.element(page.getByText(zoneTimes().minute)).toBeVisible();

    const time = page.getByRole("time").query();
    requireTestCondition(
      time !== null && time !== undefined,
      "No time was rendered",
    );
    const look = getComputedStyle(time);

    expect(look.fontFamily).toBe(getComputedStyle(document.body).fontFamily);
    expect(look.fontVariantNumeric).toBe("tabular-nums");
    expect(Math.abs((await boxOf(time)).width - reservedWidth)).toBeLessThan(
      Number.parseFloat(look.fontSize),
    );
  });
});
