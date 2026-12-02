import { expect, test } from "vitest";
import { boxOf, nextRenderingUpdate } from "../../support/stable/browser.ts";

const GROWN_WIDTH_PX = 120;

function appendBox(): HTMLElement {
  const box = document.createElement("div");
  box.style.width = "40px";
  document.body.append(box);
  return box;
}

async function boxAfterGrowth(box: HTMLElement): Promise<number> {
  const growth = nextRenderingUpdate().then(() =>
    box.animate(
      [{ width: "40px" }, { width: `${GROWN_WIDTH_PX.toString(10)}px` }],
      {
        duration: 100,
        fill: "forwards",
      },
    ),
  );
  try {
    const { width } = await boxOf(box);
    return width;
  } finally {
    (await growth).cancel();
  }
}

test("the settled box includes growth that starts after the first paint", async () => {
  const box = appendBox();
  try {
    await expect(boxAfterGrowth(box)).resolves.toBe(GROWN_WIDTH_PX);
  } finally {
    box.remove();
  }
});
