import type { Page } from "@playwright/test";
import type { CDPSession } from "puppeteer-core";
import { WINDOW_MS } from "../support/parts/page-change/playwright.ts";

const MS_PER_SECOND = 1000;

interface Window {
  readonly start: number;
  readonly end: number;
}

type Numbers = Record<string, number>;

async function recordNetwork(session: CDPSession): Promise<{
  readonly bytes: (window: Window) => Numbers;
  readonly clear: () => void;
}> {
  const requests = new Map<
    string,
    { wallOffset: number; prefetch: boolean; type?: string }
  >();
  const transfers: { end: number; bytes: number; kind: string }[] = [];
  session.on("Network.requestWillBeSent", (event) => {
    const headers = Object.entries(event.request.headers).map(
      ([name, value]): [string, unknown] => [name.toLowerCase(), value],
    );
    const prefetch = headers.some(
      ([name, value]) =>
        name === "next-router-prefetch" ||
        name === "next-router-segment-prefetch" ||
        ((name === "purpose" || name === "sec-purpose") &&
          typeof value === "string" &&
          value.includes("prefetch")),
    );
    requests.set(event.requestId, {
      wallOffset: event.wallTime - event.timestamp,
      prefetch: prefetch || event.type === "Prefetch",
    });
  });
  session.on("Network.responseReceived", ({ requestId, type }) => {
    const request = requests.get(requestId);
    if (request !== undefined) {
      request.type = type;
    }
  });
  session.on("Network.loadingFailed", ({ requestId }) =>
    requests.delete(requestId),
  );
  session.on(
    "Network.loadingFinished",
    ({ requestId, timestamp, encodedDataLength }) => {
      const request = requests.get(requestId);
      requests.delete(requestId);
      if (request === undefined) {
        return;
      }
      let kind = request.type;
      if (request.prefetch || kind === "Prefetch") {
        kind = "prefetch";
      }
      if (kind !== undefined) {
        transfers.push({
          end: (timestamp + request.wallOffset) * MS_PER_SECOND,
          bytes: encodedDataLength,
          kind,
        });
      }
    },
  );
  await session.send("Network.enable");

  return {
    bytes: ({ start, end }: Window): Numbers => {
      const totals = new Map<string, number>();
      for (const transfer of transfers) {
        if (transfer.end >= start && transfer.end <= end) {
          totals.set(
            transfer.kind,
            (totals.get(transfer.kind) ?? 0) + transfer.bytes,
          );
        }
      }
      return {
        jsBytes: totals.get("Script") ?? 0,
        fontBytes: totals.get("Font") ?? 0,
        imageBytes: totals.get("Image") ?? 0,
        prefetchBytes: totals.get("prefetch") ?? 0,
      };
    },
    clear: (): void => {
      transfers.length = 0;
      requests.clear();
    },
  };
}

// Observe completed transfers through the end of the measured window.
async function loadWindow(page: Page): Promise<Window> {
  return await page.evaluate(
    async (duration) =>
      await new Promise<Window>((resolve) => {
        function frame(): void {
          if (performance.now() < duration) {
            requestAnimationFrame(frame);
          } else {
            resolve({
              start: performance.timeOrigin,
              end: performance.timeOrigin + duration,
            });
          }
        }
        requestAnimationFrame(frame);
      }),
    WINDOW_MS,
  );
}

export type { Numbers };
export { loadWindow, recordNetwork };
