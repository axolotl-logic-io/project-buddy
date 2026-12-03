import { usePathname } from "next/navigation";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { USER_ID, type UserId } from "@/ids.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { SignedInDaysCard } from "@/visits/signed-in-days-card.tsx";
import { SignedInVisits } from "@/visits/signed-in-visits.tsx";
import { reportVisit } from "@/visits/visit-report.ts";
import { named } from "../../support/stable/named.ts";

const THREE_VISITING_DATES = 3;
// A total as rendered before the report, and with the date it adds.
const RENDERED_TOTAL = 3;
const COUNTED_TOTAL: number = RENDERED_TOTAL + 1;

// Each test has its own account, as the dates a tab's reports added stay
// for the tab, by account.
function newAccount(): UserId {
  return USER_ID.parse(crypto.randomUUID());
}

vi.mock(import("next/navigation"), () => ({
  usePathname: vi.fn<() => string>(() => "/profile"),
}));

// The card on Profile, which rendered before the report was answered.
function daysCard(
  account: UserId,
  days: Parameters<typeof SignedInDaysCard>[0]["days"],
): ReturnType<typeof render> {
  return render(
    <>
      <SignedInVisits account={account} />
      <SignedInDaysCard account={account} days={days} />
    </>,
  );
}

function total(count: number): string {
  return `${count} ${PROFILE_COPY.daysUnit(count)}`;
}

// The Days signed in card for owner's days, which rendered before the
// report was answered, labelled so a test can tell two apart.
function labelledCard(
  label: string,
  owner: UserId,
  days: Parameters<typeof SignedInDaysCard>[0]["days"],
): JSX.Element {
  return (
    <section aria-label={label}>
      <SignedInDaysCard account={owner} days={days} />
    </section>
  );
}

describe("signed in visits", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-01T23:59:59.999Z"));
    vi.mocked(reportVisit).mockReset().mockResolvedValue({ outcome: "known" });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("a visible visit records once and ignores same-day activity", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    vi.mocked(reportVisit).mockResolvedValue({
      outcome: "added",
      day: "2026-11-01",
    });
    const screen = await render(<SignedInVisits account={account} />);
    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new Event("keydown"));
    globalThis.dispatchEvent(new Event("focus"));
    vi.mocked(usePathname).mockReturnValue("/quests");
    await screen.rerender(<SignedInVisits account={account} />);

    expect(reportVisit).toHaveBeenCalledTimes(1);
  });

  test("hidden mounting and background renders do not record, but returning with the same session does", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    const screen = await render(<SignedInVisits account={account} />);

    expect(reportVisit).not.toHaveBeenCalled();

    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("hidden");
    vi.setSystemTime(new Date("2026-11-02T00:00:00Z"));
    await screen.rerender(<SignedInVisits account={account} />);
    document.dispatchEvent(new Event("visibilitychange"));

    expect(reportVisit).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(2);
  });

  test("an idle foreground page counts the next date only on interaction or navigation", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    const screen = await render(<SignedInVisits account={account} />);
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date("2026-11-02T00:00:00Z"));
    await screen.rerender(<SignedInVisits account={account} />);

    expect(reportVisit).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event("keydown"));
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-11-03T00:00:00Z"));
    vi.mocked(usePathname).mockReturnValue("/quests");
    await screen.rerender(<SignedInVisits account={account} />);
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(THREE_VISITING_DATES);
  });

  test("in-flight visits deduplicate and a failed report retries on the next foreground event", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    const answer =
      Promise.withResolvers<Awaited<ReturnType<typeof reportVisit>>>();
    vi.mocked(reportVisit).mockReturnValueOnce(answer.promise);
    await render(<SignedInVisits account={account} />);
    document.dispatchEvent(new Event("pointerdown"));

    expect(reportVisit).toHaveBeenCalledTimes(1);

    answer.resolve({ outcome: "unrecorded" });
    await answer.promise;
    document.dispatchEvent(new Event("keydown"));
    await Promise.resolve();

    expect(reportVisit).toHaveBeenCalledTimes(2);
  });

  test("a report completing during navigation still counts as the day's report", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    const answer =
      Promise.withResolvers<Awaited<ReturnType<typeof reportVisit>>>();
    vi.mocked(reportVisit).mockReturnValueOnce(answer.promise);
    const screen = await render(<SignedInVisits account={account} />);
    vi.mocked(usePathname).mockReturnValue("/quests");
    await screen.rerender(<SignedInVisits account={account} />);
    answer.resolve({ outcome: "added", day: "2026-11-01" });
    await answer.promise;
    document.dispatchEvent(new Event("pointerdown"));

    expect(reportVisit).toHaveBeenCalledTimes(1);
  });

  test.each(["/login", "/signup", "/login/link"])(
    "the authentication page %s cannot report a failed sign-in as a visit",
    { tags: ["product-outcome"] },
    async (pathname) => {
      vi.mocked(usePathname).mockReturnValue(pathname);
      await render(<SignedInVisits account={newAccount()} />);
      document.dispatchEvent(new Event("pointerdown"));

      expect(reportVisit).not.toHaveBeenCalled();
    },
  );

  test("a report that adds the day counts it on the page's total, without fetching the page again", {
    tags: ["product-outcome"],
  }, async () => {
    vi.mocked(reportVisit).mockResolvedValue({
      outcome: "added",
      day: "2026-11-01",
    });
    await daysCard(newAccount(), {
      total: 0,
      trackedSince: null,
      lastDay: null,
    });
    const card = page.getByRole(...named("region", PROFILE_COPY.daysHeading));

    await expect
      .element(card.getByText(total(1), { exact: true }))
      .toBeVisible();
    await expect
      .element(
        card.getByText(PROFILE_COPY.daysTracking("2026-11-01"), {
          exact: true,
        }),
      )
      .toBeVisible();
  });

  test("a day the rendered total already counts is not counted again", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    vi.mocked(reportVisit).mockResolvedValue({
      outcome: "added",
      day: "2026-11-01",
    });
    await render(
      <>
        <SignedInVisits account={account} />
        {labelledCard("Rendered before the date", account, {
          total: RENDERED_TOTAL,
          trackedSince: "2026-10-20",
          lastDay: "2026-10-31",
        })}
        {labelledCard("Rendered with the date", account, {
          total: RENDERED_TOTAL,
          trackedSince: "2026-10-20",
          lastDay: "2026-11-01",
        })}
      </>,
    );

    await expect
      .element(
        page
          .getByRole(...named("region", "Rendered before the date"))
          .getByText(total(COUNTED_TOTAL), { exact: true }),
      )
      .toBeVisible();
    await expect
      .element(
        page
          .getByRole(...named("region", "Rendered with the date"))
          .getByText(total(RENDERED_TOTAL), { exact: true }),
      )
      .toBeVisible();
  });

  test("a date one account's report adds is not counted on another account's total", {
    tags: ["product-outcome"],
  }, async () => {
    const account = newAccount();
    vi.mocked(reportVisit).mockResolvedValue({
      outcome: "added",
      day: "2026-11-01",
    });
    const other = USER_ID.parse(crypto.randomUUID());
    const days = {
      total: RENDERED_TOTAL,
      trackedSince: "2026-10-20",
      lastDay: "2026-10-31",
    };
    await render(
      <>
        <SignedInVisits account={account} />
        {labelledCard("Reporting account", account, days)}
        {labelledCard("Other account", other, days)}
      </>,
    );

    await expect
      .element(
        page
          .getByRole(...named("region", "Reporting account"))
          .getByText(total(COUNTED_TOTAL), { exact: true }),
      )
      .toBeVisible();
    await expect
      .element(
        page
          .getByRole(...named("region", "Other account"))
          .getByText(total(RENDERED_TOTAL), { exact: true }),
      )
      .toBeVisible();
  });
});
