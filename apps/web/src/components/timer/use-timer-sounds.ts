import { useEffect, useRef } from "react";
import { playSound } from "@/sounds/sound-effects.ts";
import {
  phaseStartMs,
  type TimerSchedule,
  timerPath,
  timerPhaseAt,
} from "@/timer/schedule.ts";

// How late the timer may notice a period's start and still play its sound.
// A background tab may read its clock only once a minute.
const LATE_LIMIT_MS = 60_000;

// Plays the timer's sound as a period begins: when the time the timer
// shows, nowMs, is the first in a new period, at most a minute late. The
// first time a schedule shows plays nothing, and neither does coming back to
// a period that began longer ago, so missed periods are never replayed.
function useTimerSounds(
  schedule: TimerSchedule,
  nowMs: number | undefined,
): void {
  const shownRef = useRef<{ schedule: string; nowMs: number } | undefined>(
    undefined,
  );
  const { workMinutes, breakMinutes, startMs } = schedule;
  useEffect(() => {
    if (nowMs === undefined) {
      return;
    }
    const periods = { workMinutes, breakMinutes, startMs };
    const shown = timerPath(periods);
    let before: number | undefined;
    if (shownRef.current?.schedule === shown) {
      before = shownRef.current.nowMs;
    }
    shownRef.current = { schedule: shown, nowMs };
    const start = phaseStartMs(periods, nowMs);
    if (
      before === undefined ||
      start === undefined ||
      start <= before ||
      nowMs - start > LATE_LIMIT_MS
    ) {
      return;
    }
    const phase = timerPhaseAt(periods, nowMs);
    if (phase.kind === "break") {
      playSound("break-begins");
    } else {
      playSound("work-begins");
    }
  }, [workMinutes, breakMinutes, startMs, nowMs]);
}

export { useTimerSounds };
