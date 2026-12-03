// The save action expires the ledger's cached reads. Timers that are
// already mounted can then read the new totals, including in another tab.
import { useSyncExternalStore } from "react";

const KEY = "essay:saved-words";
let latest = "";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function changed(event: StorageEvent): void {
    if (event.key === KEY) {
      latest = event.newValue ?? "";
      listener();
    }
  }
  globalThis.addEventListener("storage", changed);
  return (): void => {
    listeners.delete(listener);
    globalThis.removeEventListener("storage", changed);
  };
}

function current(): string {
  return latest;
}

function empty(): string {
  return "";
}

function useSavedWords(): string {
  return useSyncExternalStore(subscribe, current, empty);
}

function noteSavedWords(): void {
  latest = crypto.randomUUID();
  for (const listener of listeners) {
    listener();
  }
  try {
    localStorage.setItem(KEY, latest);
  } catch {
    // The same tab has already been notified.
  }
}

export { noteSavedWords, useSavedWords };
