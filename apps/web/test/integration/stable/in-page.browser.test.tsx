import { describe, expect, test, vi } from "vitest";
import {
  nextRenderingUpdate,
  settle,
  waitForCondition,
} from "../../support/stable/in-page.ts";

async function afterFrames(frames: number): Promise<void> {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );
  if (frames > 1) {
    await afterFrames(frames - 1);
  }
}

describe("in-page browser operations", () => {
  test("settling includes an animation started after the first paint", async () => {
    const panel = document.createElement("div");
    document.body.append(panel);
    const startFrame = 3;
    const animationDuration = 100;
    const start = afterFrames(startFrame).then(() =>
      panel.animate([{ opacity: 0 }, { opacity: 0.5 }], {
        duration: animationDuration,
        fill: "forwards",
      }),
    );
    try {
      await settle({ target: panel });

      expect(getComputedStyle(panel).opacity).toBe("0.5");
    } finally {
      (await start).cancel();
      panel.remove();
    }
  });

  test.each(["pause", "zero rate"])(
    "settling releases an animation that stops after sampling: %s",
    async (stop) => {
      const panel = document.createElement("div");
      document.body.append(panel);
      const duration = 60_000;
      const animation = panel.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration,
      });
      const stopFrame = 2;
      const stopped = afterFrames(stopFrame).then(() => {
        if (stop === "pause") {
          animation.pause();
        } else {
          animation.playbackRate = 0;
        }
      });
      try {
        await settle({ target: panel });
        await stopped;

        expect(animation.playState).not.toBe("finished");
      } finally {
        animation.cancel();
        panel.remove();
      }
    },
  );

  test("settling waits for a rendering update even when the clock advances", async () => {
    const render = Promise.withResolvers<FrameRequestCallback>();
    const rendering = vi
      .spyOn(globalThis, "requestAnimationFrame")
      .mockImplementationOnce((callback) => {
        render.resolve(callback);
        return 0;
      });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const settled = settle({ target: document.body });
      const result = settled.then(
        () => "settled",
        (error: unknown) => error,
      );
      const frame = await render.promise;
      const timeWithoutRendering = 5100;
      await vi.advanceTimersByTimeAsync(timeWithoutRendering);
      frame(performance.now());

      await expect(result).resolves.toBe("settled");
    } finally {
      vi.useRealTimers();
      rendering.mockRestore();
    }
  });

  test("settling names animations that outlast its deadline", async () => {
    const panel = document.createElement("div");
    document.body.append(panel);
    const stuckDuration = 60_000;
    const animation = panel.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: stuckDuration,
      id: "quest panel entrance",
    });
    // The next rendering update may never arrive. Diagnostics still need the
    // animation the wait captured, even if a new sample would omit it.
    const rendering = vi
      .spyOn(globalThis, "requestAnimationFrame")
      .mockImplementation(() => 0);
    const pending = settle({
      target: panel,
      description: "The quest panel",
      timeout: 100,
    });
    animation.pause();
    try {
      await expect(pending).rejects.toThrow(
        "The quest panel is still animating: quest panel entrance",
      );
    } finally {
      rendering.mockRestore();
      animation.cancel();
      panel.remove();
    }
  });

  test("the named condition supports an asynchronous paint observation", async () => {
    let painted = false;
    const paint = nextRenderingUpdate().then(() => {
      painted = true;
    });
    const conditionLimit = 1000;
    await waitForCondition(
      "Swatch ornaments",
      async () => {
        await nextRenderingUpdate();
        return painted;
      },
      conditionLimit,
    );
    await paint;
    const deadline = 100;

    await expect(
      waitForCondition("Swatch ornaments", () => false, deadline),
    ).rejects.toThrow("Swatch ornaments never appeared");
  });
});
