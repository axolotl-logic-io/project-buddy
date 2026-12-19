"use client";

import Link from "next/link";
import {
  type JSX,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useThemeChoice } from "@/client/features/appearance/use-theme-choice.ts";
import { TimerFace } from "@/client/features/timer/timer-face.tsx";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import { Button } from "@/client/shared/ui/button.tsx";
import { DialogActions } from "@/client/shared/ui/dialog-actions.tsx";
import { SelectField, TextAreaField } from "@/client/shared/ui/field.tsx";
import { useNotification } from "@/client/shared/ui/use-notification.ts";
import { useHydrated } from "@/client/shared/use-hydrated.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import {
  type TimerSchedule,
  timerPhaseAt,
} from "@/shared/domain/timer/schedule.ts";
import { THEME_COPY } from "@/shared/presentation/copy/theme.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import {
  parseTimerTheme,
  TIMER_THEME_PARAM,
  themeAttributes,
} from "@/shared/presentation/themes/theme-choice.ts";
import { THEMES, type Theme } from "@/shared/presentation/themes/themes.ts";
import { sharedTimerPath } from "@/shared/presentation/timer/shared-timer.ts";
import { TIMER_STAGE_CLASSES } from "@/shared/presentation/timer/timer-classes.ts";
import { buttonAppearance } from "@/shared/presentation/ui/button-appearance.ts";
import { FieldHint } from "@/shared/presentation/ui/field-hint.tsx";
import { Icon } from "@/shared/presentation/ui/icon.tsx";

function StreamPreview({
  schedule,
  theme,
}: {
  readonly schedule: TimerSchedule;
  readonly theme: Theme;
}): JSX.Element {
  const preview = timerPhaseAt(schedule, schedule.startMs);
  return (
    <figure className="grid min-w-0 content-start gap-2">
      <FieldHint as="figcaption">{TIMER_COPY.streamPreview}</FieldHint>
      <div
        className="flex h-timer-preview flex-col rounded-box border border-line bg-background bg-center bg-cover bg-timer-preview"
        data-timer-viewport="preview"
        {...themeAttributes(theme)}
      >
        <div className={TIMER_STAGE_CLASSES} data-timer-stage="">
          {preview.kind !== "not-started" && (
            <TimerFace phase={preview} theme={theme} words={undefined} />
          )}
        </div>
      </div>
    </figure>
  );
}

// Shares the account's current timer with a browser source or another visitor.
function StreamUrlGenerator({
  account,
  schedule,
}: {
  readonly account: UserId;
  readonly schedule: TimerSchedule | undefined;
}): JSX.Element {
  const hydrated = useHydrated();
  const preference = useThemeChoice();
  const [opened, setOpened] = useState(false);
  const [selected, setSelected] = useState<Theme | undefined>(undefined);
  const show = useNotification();
  const copyAttemptRef = useRef(0);
  const theme = selected ?? preference;
  const query = { [TIMER_THEME_PARAM]: theme };
  const path = sharedTimerPath(account);
  let url = "";
  if (hydrated) {
    url = new URL(
      `${path}?${new URLSearchParams(query).toString()}`,
      globalThis.location.origin,
    ).href;
  }
  useLayoutEffect(() => {
    if (opened === false || url === "") {
      return;
    }
    return (): void => {
      copyAttemptRef.current += 1;
      show(undefined);
    };
  }, [opened, show, url]);
  const copy = useCallback(async (): Promise<void> => {
    const attempt = copyAttemptRef.current + 1;
    copyAttemptRef.current = attempt;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      if (copyAttemptRef.current === attempt) {
        show(TIMER_COPY.streamCopyFailed, { error: true });
      }
      return;
    }
    if (copyAttemptRef.current === attempt) {
      show(TIMER_COPY.copied);
    }
  }, [show, url]);
  const copyUrl = useCallback((): void => {
    reportAsyncEventFailure(copy());
  }, [copy]);

  const changeTheme = useCallback((value: string): void => {
    setSelected(parseTimerTheme(value));
  }, []);
  const close = useCallback((): void => {
    setOpened(false);
  }, []);

  return (
    <FormDialog
      title={TIMER_COPY.makeStreamUrl}
      closeLabel={TIMER_COPY.closeStreamUrl}
      wide={true}
      trigger={
        <Button variant="row" icon="screen">
          {TIMER_COPY.makeStreamUrl}
          <Icon className="ms-auto text-muted" name="chevron-right" />
        </Button>
      }
      open={opened}
      onOpenChange={setOpened}
    >
      <div className="grid min-w-0 gap-5 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <SelectField
            label={TIMER_COPY.streamTheme}
            onValueChange={changeTheme}
            value={theme}
            options={THEMES.map((option) => ({
              value: option,
              label: THEME_COPY.themes[option],
            }))}
          />
          <TextAreaField
            label={TIMER_COPY.streamUrl}
            readOnly={true}
            rows={3}
            value={url}
          />
          <DialogActions>
            <Link
              href={{ pathname: path, query }}
              onNavigate={close}
              {...buttonAppearance({ variant: "secondary" })}
            >
              {TIMER_COPY.streamOpen}
            </Link>
            <Button disabled={url === ""} onClick={copyUrl}>
              {TIMER_COPY.streamCopy}
            </Button>
          </DialogActions>
          <FieldHint>{TIMER_COPY.streamHint}</FieldHint>
        </div>
        {schedule !== undefined && (
          <StreamPreview schedule={schedule} theme={theme} />
        )}
      </div>
    </FormDialog>
  );
}

export { StreamUrlGenerator };
