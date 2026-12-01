"use client";

// An Activity that never hydrates, inside one the Hide button hides, with
// content after both. The server renders it all; in the browser the inner
// Activity's content waits forever, so React leaves its server HTML in
// place, as it does a header slot whose code hasn't arrived.
import React, {
  type JSX,
  use,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";

// Biome can't read the components React's types declare, so Activity is
// read from the default export.
const Activity: typeof React.Activity = React.Activity;

const NOT_HYDRATED_TEXT = "Not hydrated";
const AFTER_TEXT = "After the Activity";
const HIDE_LABEL = "Hide";

const NEVER = new Promise<never>(() => undefined);

function subscribeToNothing(): () => void {
  return (): void => undefined;
}

function hydrated(): boolean {
  return true;
}

function notHydrated(): boolean {
  return false;
}

function NeverHydrates(): string {
  if ("document" in globalThis) {
    use(NEVER);
  }
  return NOT_HYDRATED_TEXT;
}

// The same element on every render, so re-rendering the page doesn't make
// React hydrate the inner Activity first, which would wait forever.
const NOT_HYDRATED: JSX.Element = (
  <Activity>
    <p>
      <NeverHydrates />
    </p>
  </Activity>
);

interface HideButtonProps {
  readonly onHide: () => void;
}

// Enabled once hydrated. Keeping that state here leaves the page's render,
// and so the Activities, alone until the click.
function HideButton({ onHide }: HideButtonProps): JSX.Element {
  const isHydrated = useSyncExternalStore(
    subscribeToNothing,
    hydrated,
    notHydrated,
  );
  return (
    <button disabled={!isHydrated} onClick={onHide} type="button">
      {HIDE_LABEL}
    </button>
  );
}

export default function Page(): JSX.Element {
  const [mode, setMode] = useState<"visible" | "hidden">("visible");
  const hide = useCallback((): void => setMode("hidden"), []);
  return (
    <div>
      <Activity mode={mode}>{NOT_HYDRATED}</Activity>
      <p>{AFTER_TEXT}</p>
      <HideButton onHide={hide} />
    </div>
  );
}
