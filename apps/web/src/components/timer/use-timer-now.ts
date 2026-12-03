import { useEffect, useState } from "react";
import { msUntilNextSecond, type TimerSchedule } from "@/timer/schedule.ts";

// The time now, as clock tells it, kept current to the second the
// countdown shows: read again as each second of the schedule passes and as
// the tab comes back into view, so a tab that was in the background or a
// device that slept shows the current phase at once. Undefined until the
// page is in the browser, whose clock it follows.
function useTimerNow(
  schedule: TimerSchedule,
  clock: () => number,
): number | undefined {
  const [now, setNow] = useState<number | undefined>();
  const { workMinutes, breakMinutes, startMs } = schedule;
  useEffect(() => {
    const periods = { workMinutes, breakMinutes, startMs };
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function tick(): void {
      clearTimeout(timeout);
      const time = clock();
      setNow(time);
      timeout = setTimeout(tick, msUntilNextSecond(periods, time));
    }
    function tickWhenShown(): void {
      if (document.visibilityState === "visible") {
        tick();
      }
    }
    tick();
    document.addEventListener("visibilitychange", tickWhenShown);
    return (): void => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", tickWhenShown);
    };
  }, [workMinutes, breakMinutes, startMs, clock]);
  return now;
}

export { useTimerNow };
