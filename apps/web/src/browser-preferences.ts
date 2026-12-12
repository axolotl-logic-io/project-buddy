import { useMemo, useSyncExternalStore } from "react";

type StorageScope = "localStorage" | "sessionStorage";
type ChangePolicy = "silent" | "stored" | "failed-write" | "latest";

interface BrowserPreferences<Value> {
  readonly subscribe: (listener: () => void) => () => void;
  readonly snapshot: (key: string, area?: StorageScope) => string | null;
  readonly missing: string | null;
  readonly decode: (stored: string | null) => Value;
  readonly write: (key: string, value: string, area?: StorageScope) => void;
}

function parsePreferenceJson(stored: string | null): unknown {
  try {
    return JSON.parse(stored ?? "null");
  } catch {
    return undefined;
  }
}

// Owns the string snapshot and storage failures. Callers decode their own
// values, and can share one subscription across a family of keys.
function createBrowserPreferences<Value>(
  decode: (stored: string | null) => Value,
  changes: ChangePolicy,
  scope: StorageScope = "localStorage",
  missing: string | null = null,
): BrowserPreferences<Value> {
  const listeners = new Set<() => void>();
  const fallback = new Map<string, string>();

  function subscribe(listener: () => void): () => void {
    if (changes === "silent") {
      return (): void => undefined;
    }
    listeners.add(listener);
    globalThis.addEventListener("storage", listener);
    return (): void => {
      listeners.delete(listener);
      globalThis.removeEventListener("storage", listener);
    };
  }

  function snapshot(key: string, area: StorageScope = scope): string | null {
    try {
      return globalThis[area].getItem(key) ?? missing;
    } catch {
      return fallback.get(key) ?? missing;
    }
  }

  function write(key: string, value: string, area: StorageScope = scope): void {
    if (changes === "latest") {
      fallback.set(key, value);
    }
    let storage: Storage | undefined;
    try {
      storage = globalThis[area];
      storage.setItem(key, value);
    } catch {
      if (changes === "failed-write") {
        fallback.set(key, value);
      }
      // Sound choices notify if storage is inaccessible, but a rejected
      // setItem leaves their subscribers alone.
      if (changes === "stored" && storage !== undefined) {
        return;
      }
    }
    for (const listener of listeners) {
      listener();
    }
  }

  return { subscribe, snapshot, missing, decode, write };
}

function useBrowserPreference<Value>(
  preference: BrowserPreferences<Value>,
  key: string,
  area?: StorageScope,
): Value {
  const { subscribe, snapshot, missing, decode } = preference;
  const stored = useSyncExternalStore(
    subscribe,
    () => snapshot(key, area),
    () => missing,
  );
  return useMemo(() => decode(stored), [decode, stored]);
}

export type { StorageScope };
export { createBrowserPreferences, parsePreferenceJson, useBrowserPreference };
