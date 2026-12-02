import type { Locator } from "@playwright/test";

const WINDOW_MS = 5000;

interface Window {
  readonly start: number;
  readonly end: number;
}
type Numbers = Record<string, number>;

interface ActionWindow extends Window {
  readonly numbers: Numbers;
}

interface ActionObserver {
  readonly finish: (url: string) => Promise<ActionWindow>;
  readonly viewportChanged: () => Promise<boolean>;
  readonly close: () => Promise<void>;
}

// Capture rendered main content at frame boundaries. A click that navigates
// to a new document discards this observer and cannot pass as an in-app swap.
async function observePageChange(
  target: Locator,
  label: string,
  loading: string,
): Promise<ActionObserver> {
  const observer = await target.evaluateHandle(
    (link, { trailLabel, loadingCopy, duration }) => {
      // A frame-by-frame observer runs inside the page during navigation.
      // Runner role locators cannot sample each frame synchronously.
      function main(): string {
        return document.querySelector("main")?.innerText ?? "";
      }
      function viewport(): string {
        return `${innerWidth.toString(10)}x${innerHeight.toString(10)}/${visualViewport?.width.toString(10) ?? "unavailable"}x${visualViewport?.height.toString(10) ?? "unavailable"}`;
      }
      const initialViewport = viewport();
      let viewportChanged = false;
      function resize(): void {
        if (initialViewport !== viewport()) {
          viewportChanged = true;
        }
      }
      window.addEventListener("resize", resize);
      visualViewport?.addEventListener("resize", resize);

      const shifts: number[] = [];
      const shiftObserver = new PerformanceObserver((event) => {
        shifts.push(...event.getEntries().map(({ startTime }) => startTime));
      });
      shiftObserver.observe({ type: "layout-shift" });

      const frames: {
        text: string;
        url: string;
        busy: boolean;
        time: number;
      }[] = [];
      let start: number | undefined;
      let frameId = 0;
      let feedbackMs: number | undefined;
      let feedbackFrame = false;
      let initialText = "";

      function frame(): void {
        const time = performance.now();
        const trail = document.querySelector(`[aria-label="${trailLabel}"]`);
        const busy = trail?.getAttribute("aria-busy") === "true";
        if (start !== undefined) {
          if (feedbackFrame && feedbackMs === undefined) {
            feedbackMs = time - start;
          }
          feedbackFrame =
            busy &&
            trail.querySelector("[role=status]")?.textContent.trim() ===
              loadingCopy;
        }
        const text = main();
        const url = location.href;
        const last = frames.at(-1);
        if (last?.text !== text || last.url !== url || last.busy !== busy) {
          frames.push({ text, url, busy, time });
        }
        resize();
        frameId = requestAnimationFrame(frame);
      }

      function click(event: Event): void {
        initialText = main();
        start = event.timeStamp;
        frameId = requestAnimationFrame(frame);
      }

      link.addEventListener("click", click, { capture: true, once: true });

      return {
        viewportChanged: (): boolean =>
          viewportChanged || initialViewport !== viewport(),
        close: (): void => {
          link.removeEventListener("click", click, true);
          window.removeEventListener("resize", resize);
          visualViewport?.removeEventListener("resize", resize);
          shiftObserver.disconnect();
          cancelAnimationFrame(frameId);
        },
        finish: async (url: string): Promise<ActionWindow> => {
          if (start === undefined) {
            throw new Error(
              "page change check: the audited link received no click",
            );
          }
          const clickedAt: number = start;
          const end = clickedAt + duration;
          const destination = main();
          return await new Promise<ActionWindow>((resolve) => {
            function finish(): void {
              if (performance.now() < end) {
                requestAnimationFrame(finish);
                return;
              }
              const swap = frames.find(
                ({ text, url: address, busy }) =>
                  address === url && text === destination && !busy,
              );
              let changes = 0;
              let shown = initialText;
              for (const { text } of frames) {
                if (text !== shown) {
                  shown = text;
                  changes += 1;
                }
              }
              const pendingShifts = shiftObserver
                .takeRecords()
                .map(({ startTime }) => startTime);
              const numbers: Numbers = {
                mainSwaps: changes,
                singleSwap: Number(
                  changes === 1 && shown === destination && swap !== undefined,
                ),
                layoutShifts: [...shifts, ...pendingShifts].filter(
                  (time) =>
                    time >= clickedAt &&
                    time <= Math.max(end, swap?.time ?? end),
                ).length,
              };
              if (swap !== undefined) {
                Object.assign(numbers, { swapMs: swap.time - clickedAt });
              }
              if (feedbackMs !== undefined) {
                Object.assign(numbers, { feedbackMs });
              }
              resolve({
                start: performance.timeOrigin + clickedAt,
                end: performance.timeOrigin + end,
                numbers,
              });
            }
            requestAnimationFrame(finish);
          });
        },
      };
    },
    { trailLabel: label, loadingCopy: loading, duration: WINDOW_MS },
  );

  return {
    finish: async (address: string): Promise<ActionWindow> =>
      await observer.evaluate((probe, url) => probe.finish(url), address),
    viewportChanged: async (): Promise<boolean> =>
      await observer.evaluate((probe) => probe.viewportChanged()),
    close: async (): Promise<void> => {
      await observer.evaluate((probe) => {
        probe.close();
      });
      await observer.dispose();
    },
  };
}

export { observePageChange, WINDOW_MS };
