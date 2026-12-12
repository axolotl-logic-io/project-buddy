"use client";

import Link from "next/link";
import {
  type ChangeEvent,
  type JSX,
  type MouseEvent,
  useCallback,
  useId,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { useRememberedDurations } from "@/components/timer/remembered-durations.ts";
import { TIMER_STAGE_CLASSES } from "@/components/timer/timer-classes.ts";
import { TimerFace } from "@/components/timer/timer-display.tsx";
import { Button } from "@/components/ui/button.tsx";
import { DialogSurface } from "@/components/ui/dialog-surface.tsx";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/ui/field.tsx";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
import {
  parseTimerTheme,
  TIMER_THEME_PARAM,
  themeAttributes,
} from "@/themes/theme-choice.ts";
import { THEME_MODES, type ThemeMode } from "@/themes/themes.ts";
import { useThemeChoice } from "@/themes/use-theme-choice.ts";
import {
  GLOBAL_START_MS,
  LONGEST_MINUTES,
  parseTimerDurations,
  TIMER_MODE_PARAM,
  TIMER_ONLY_VALUE,
  type TimerSchedule,
  timerPath,
  timerPhaseAt,
} from "@/timer/schedule.ts";
import { THEME_COPY } from "@/ui/copy/theme.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

// What opens the generator: a button of its own, or a row in a group of
// panel rows (.panel-rows).
type StreamUrlTrigger = "button" | "row";

function StreamUrlButton({
  trigger,
  open,
}: {
  readonly trigger: StreamUrlTrigger;
  readonly open: (event: MouseEvent<HTMLButtonElement>) => void;
}): JSX.Element {
  if (trigger === "row") {
    return (
      <Button aria-haspopup="dialog" onClick={open} variant="row">
        <Icon name="screen" />
        {TIMER_COPY.makeStreamUrl}
        <Icon className="ms-auto text-muted" name="chevron-right" />
      </Button>
    );
  }
  return (
    <Button
      aria-haspopup="dialog"
      className="self-start"
      onClick={open}
      variant="secondary"
    >
      {TIMER_COPY.makeStreamUrl}
    </Button>
  );
}

function StreamPreview({
  schedule,
  theme,
}: {
  readonly schedule: TimerSchedule;
  readonly theme: Parameters<typeof themeAttributes>[0];
}): JSX.Element {
  const preview = timerPhaseAt(schedule, schedule.startMs);
  return (
    <figure className="grid min-w-0 content-start gap-2">
      <FieldHint as="figcaption">{TIMER_COPY.streamPreview}</FieldHint>
      <div
        className="timer-viewport-container flex h-timer-preview flex-col rounded-box border border-line bg-background bg-center bg-cover bg-timer-preview"
        data-timer-viewport="preview"
        {...themeAttributes(theme)}
      >
        <div className={TIMER_STAGE_CLASSES}>
          {preview.kind !== "not-started" && (
            <TimerFace phase={preview} words={undefined} />
          )}
        </div>
      </div>
    </figure>
  );
}

// Makes a Focus URL for a streaming app's browser source, in a dialog that
// its trigger opens.
function StreamUrlGenerator({
  initialSchedule,
  trigger = "button",
}: {
  readonly initialSchedule?: TimerSchedule | undefined;
  readonly trigger?: StreamUrlTrigger;
} = {}): JSX.Element {
  const remembered = useRememberedDurations();
  const hydrated = useHydrated();
  const preference = useThemeChoice();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [opened, setOpened] = useState(false);
  const [work, setWork] = useState<string | undefined>(undefined);
  const [rest, setRest] = useState<string | undefined>(undefined);
  const [selectedMode, setSelectedMode] = useState<ThemeMode | undefined>(
    undefined,
  );
  const [copyResult, setCopyResult] = useState<
    { url: string; message: string } | undefined
  >(undefined);
  const mode = selectedMode ?? preference.mode;
  const workMinutes =
    work ?? String(initialSchedule?.workMinutes ?? remembered.workMinutes);
  const breakMinutes =
    rest ?? String(initialSchedule?.breakMinutes ?? remembered.breakMinutes);
  const durations = parseTimerDurations({ workMinutes, breakMinutes });
  const schedule = {
    ...(durations ?? initialSchedule ?? remembered),
    startMs: initialSchedule?.startMs ?? GLOBAL_START_MS,
  };
  const query = {
    [TIMER_MODE_PARAM]: TIMER_ONLY_VALUE,
    [TIMER_THEME_PARAM]: mode,
  };
  const path = timerPath(schedule);
  let url = "";
  if (hydrated && durations !== undefined) {
    url = new URL(
      `${path}?${new URLSearchParams(query).toString()}`,
      globalThis.location.origin,
    ).href;
  }
  const copy = useCallback(async (): Promise<void> => {
    let message: string = TIMER_COPY.copied;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      message = TIMER_COPY.streamCopyFailed;
    }
    setCopyResult({ url, message });
  }, [url]);
  const copyUrl = useCallback((): void => {
    reportAsyncEventFailure(copy());
  }, [copy]);

  const changeWork = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setWork(event.currentTarget.value);
      setCopyResult(undefined);
    },
    [],
  );

  const changeBreak = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setRest(event.currentTarget.value);
      setCopyResult(undefined);
    },
    [],
  );

  const changeMode = useCallback((value: string): void => {
    setSelectedMode(parseTimerTheme(value));
    setCopyResult(undefined);
  }, []);

  const open = useCallback((event: MouseEvent<HTMLButtonElement>): void => {
    // Safari does not focus a button on click, which would prevent the
    // native dialog from returning focus to its opener.
    event.currentTarget.focus({ preventScroll: true });
    setCopyResult(undefined);
    setOpened(true);
    dialogRef.current?.showModal();
  }, []);
  const close = useCallback((): void => {
    dialogRef.current?.close();
  }, []);

  const markClosed = useCallback((): void => {
    if (dialogRef.current?.open !== true) {
      setOpened(false);
    }
  }, []);

  return (
    <>
      <StreamUrlButton trigger={trigger} open={open} />
      <DialogSurface
        kind="native"
        aria-labelledby={headingId}
        wide={true}
        onClose={markClosed}
        ref={dialogRef}
      >
        <div className="flex items-center justify-between gap-3">
          <Heading id={headingId}>{TIMER_COPY.makeStreamUrl}</Heading>
          <Button
            aria-label={TIMER_COPY.closeStreamUrl}
            className="min-w-(--target-size)"
            onClick={close}
            variant="secondary"
          >
            <Icon name="close" />
          </Button>
        </div>
        {opened === true && (
          <div className="grid min-w-0 gap-5 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label={TIMER_COPY.streamWork}
                  max={LONGEST_MINUTES}
                  min={1}
                  onChange={changeWork}
                  type="number"
                  value={workMinutes}
                />
                <TextField
                  label={TIMER_COPY.streamBreak}
                  max={LONGEST_MINUTES}
                  min={1}
                  onChange={changeBreak}
                  type="number"
                  value={breakMinutes}
                />
              </div>
              {durations === undefined && (
                <Alert boxed={false}>{TIMER_COPY.streamInvalid}</Alert>
              )}
              <SelectField
                label={TIMER_COPY.streamTheme}
                onValueChange={changeMode}
                value={mode}
                options={THEME_MODES.map((option) => ({
                  value: option,
                  label: THEME_COPY.modes[option],
                }))}
              />
              <TextAreaField
                label={TIMER_COPY.streamUrl}
                readOnly={true}
                rows={3}
                value={url}
              />
              <div className="flex flex-wrap gap-2">
                <Button disabled={url === ""} onClick={copyUrl}>
                  {TIMER_COPY.streamCopy}
                </Button>
                {durations !== undefined && (
                  <Button asChild={true} variant="secondary">
                    <Link href={{ pathname: path, query }} onNavigate={close}>
                      {TIMER_COPY.streamOpen}
                    </Link>
                  </Button>
                )}
              </div>
              <FieldHint>{TIMER_COPY.streamHint}</FieldHint>
              <FormStatus>
                {copyResult?.url === url && copyResult.message}
              </FormStatus>
            </div>
            <StreamPreview
              schedule={schedule}
              theme={{ ...preference, mode }}
            />
          </div>
        )}
      </DialogSurface>
    </>
  );
}

export { StreamUrlGenerator };
