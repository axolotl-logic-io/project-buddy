"use client";

import { type JSX, useCallback, useEffect, useState } from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { PanelLink } from "@/components/site-panel.tsx";
import { SoundChoices } from "@/components/sound-choices.tsx";
import { StreamUrlGenerator } from "@/components/timer/stream-url-generator.tsx";
import { TimerPreferences } from "@/components/timer/timer-preferences.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { PanelLabel, PanelRows } from "@/components/ui/panel-section.tsx";
import type { SoundKind } from "@/sounds/sound-effects.ts";
import { TIMER_PATH, type TimerSchedule } from "@/timer/schedule.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// How long Copy link shows what became of the copy before it reads Copy
// link again.
const COPY_RESULT_MS = 2000;

// Timer preferences switch the timer's sound alone; Settings has the rest.
const TIMER_SOUNDS: readonly SoundKind[] = ["timer"];

type CopyResult = "idle" | "copied" | "failed";

const COPY_LABELS: Readonly<Record<CopyResult, string>> = {
  idle: TIMER_COPY.copyLink,
  copied: TIMER_COPY.copiedLabel,
  failed: TIMER_COPY.copyFailedLabel,
};

const COPY_STATUS: Readonly<Record<CopyResult, string>> = {
  idle: "",
  copied: TIMER_COPY.copied,
  failed: TIMER_COPY.copyFailed,
};

// Copies the page's link, as a row in a group of panel rows. The button
// says for a moment whether it could, and a hidden status line says it to a
// screen reader.
function CopyLink(): JSX.Element {
  const [result, setResult] = useState<CopyResult>("idle");
  useEffect(() => {
    if (result === "idle") {
      return;
    }
    const timeout = setTimeout(() => {
      setResult("idle");
    }, COPY_RESULT_MS);
    return (): void => {
      clearTimeout(timeout);
    };
  }, [result]);
  const copy = useCallback(async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(globalThis.location.href);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }, []);
  const copyLink = useCallback((): void => {
    reportAsyncEventFailure(copy());
  }, [copy]);
  return (
    <>
      <Button onClick={copyLink} variant="row">
        <Icon name="link" />
        {COPY_LABELS[result]}
      </Button>
      <p className="sr-only" role="status">
        {COPY_STATUS[result]}
      </p>
    </>
  );
}

// The ways to share a schedule: its link, and a Stream URL for a streaming
// app, in a group named Share. Like Sounds beside it, the group has a
// legend, not a heading, so the panel's headings don't depend on the page's.
function ShareSchedule({
  schedule,
}: {
  readonly schedule: TimerSchedule;
}): JSX.Element {
  return (
    <fieldset className="m-0 mt-3 flex min-w-0 flex-col border-0 p-0">
      <PanelLabel as="legend">{TIMER_COPY.share}</PanelLabel>
      <PanelRows>
        <CopyLink />
        <StreamUrlGenerator initialSchedule={schedule} trigger="row" />
      </PanelRows>
      <p className="px-2 pt-1 text-muted text-sm">{TIMER_COPY.shareHint}</p>
    </fieldset>
  );
}

function TimerTrailTools({
  schedule,
}: {
  readonly schedule: TimerSchedule;
}): JSX.Element {
  return (
    <div className="ms-auto flex min-w-min items-center gap-3 self-center">
      <TimerPreferences>
        <PanelLink href={TIMER_PATH}>{TIMER_COPY.startNewTimer}</PanelLink>
        <ShareSchedule schedule={schedule} />
        <SoundChoices kinds={TIMER_SOUNDS} />
      </TimerPreferences>
    </div>
  );
}

export { TimerTrailTools };
