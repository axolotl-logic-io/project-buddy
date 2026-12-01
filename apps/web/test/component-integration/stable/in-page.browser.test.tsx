import { expect, test } from "vitest";
import {
  nextRenderingUpdate,
  settle,
  waitForCondition,
} from "../../support/stable/in-page.ts";

async function afterFrames(frames: number): Promise<void> {
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  if (frames > 1) {
    await afterFrames(frames - 1);
  }
}

test("settling waits for the replacement title after a client navigation", async () => {
  const previous = document.title;
  const title = "Quest Overview";
  const titleElements = document.head.querySelectorAll("title");
  for (const element of titleElements) {
    element.remove();
  }
  // Hold the gap beyond the rendering updates that normally suffice.
  const metadataFrames = 8;
  const replaceTitle = afterFrames(metadataFrames).then(() => {
    document.title = title;
  });
  try {
    await settle();
    expect(document.title).toBe(title);
  } finally {
    await replaceTitle;
    document.title = previous;
  }
});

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

test("settling names animations that outlast its deadline", async () => {
  const panel = document.createElement("div");
  document.body.append(panel);
  const stuckDuration = 60_000;
  const animation = panel.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: stuckDuration,
    id: "quest panel entrance",
  });
  const deadline = 100;
  try {
    await expect(
      settle({
        target: panel,
        description: "The quest panel",
        timeout: deadline,
      }),
    ).rejects.toThrow(
      "The quest panel is still animating: quest panel entrance",
    );
  } finally {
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
