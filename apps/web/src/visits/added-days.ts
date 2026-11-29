// The UTC dates this tab's visit reports added, by account, so a Days
// signed in total on the page counts them without reloading it. The page
// rendered before its report was answered, so its total may lack the date.
// Refreshing the page would fetch it again, and a browser that cancels that
// fetch as the user leaves would make the App Router reload the page left.
import { useSyncExternalStore } from "react";
import type { UserId } from "@/ids.ts";
import type { SignedInDays } from "@/visits/signed-in-days-store.ts";

interface AddedDay {
  readonly account: UserId;
  readonly day: string;
}

const NONE: readonly AddedDay[] = [];

let added: readonly AddedDay[] = NONE;
const listeners = new Set<() => void>();

// Notes that account's report added day.
function noteAddedDay(account: UserId, day: string): void {
  added = [...added, { account, day }];
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return (): void => {
    listeners.delete(listener);
  };
}

function addedDays(): readonly AddedDay[] {
  return added;
}

// The server rendered no report's answer.
function noAddedDays(): readonly AddedDay[] {
  return NONE;
}

// days as rendered, with the dates account's reports added after the
// latest date it holds. A date it already holds is not counted again.
function countAddedDays(
  account: UserId,
  days: SignedInDays,
  reported: readonly AddedDay[],
): SignedInDays {
  const later = new Set<string>();
  for (const each of reported) {
    if (
      each.account === account &&
      (days.lastDay === null || each.day > days.lastDay)
    ) {
      later.add(each.day);
    }
  }
  if (later.size === 0) {
    return days;
  }
  const dates = [...later].sort();
  return {
    total: days.total + dates.length,
    trackedSince: days.trackedSince ?? dates[0] ?? null,
    lastDay: dates.at(-1) ?? days.lastDay,
  };
}

// account's days as rendered, counting the dates this tab has added since.
function useSignedInDays(account: UserId, days: SignedInDays): SignedInDays {
  const reported = useSyncExternalStore(subscribe, addedDays, noAddedDays);
  return countAddedDays(account, days, reported);
}

export { noteAddedDay, useSignedInDays };
