import sharp from "sharp";
import type { BrowserCommandContext } from "vitest/node";
import { boxOfNow } from "../../support/stable/box.mts";

const ANTIALIAS_INSET = 2;
const PIXEL_CENTER = 0.5;

interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface CapturedImage extends Rectangle {
  readonly data: Buffer;
  readonly channels: number;
}

// Read every rendered material channel, except the rounded transparent corners
// and their antialiased boundary. Screenshot pixels include composited shadows
// and tint, unlike the image URL, computed opacity, or a sampled center color.
interface MaterialPixels {
  readonly width: number;
  readonly height: number;
  readonly channels: number[];
  // Where each pixel in channels sits in the screenshot, as y * width + x.
  readonly positions: number[];
}

function pixelsInMaterial(
  image: CapturedImage,
  bounds: Rectangle,
  radius: number,
): MaterialPixels {
  const left = Math.floor(bounds.x);
  const top = Math.floor(bounds.y);
  const width = Math.ceil(bounds.x + bounds.width) - left;
  const height = Math.ceil(bounds.y + bounds.height) - top;
  const { channels, data } = image;
  const pixels: number[] = [];
  const positions: number[] = [];
  const offsetX = bounds.x - left;
  const offsetY = bounds.y - top;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const localX = x + PIXEL_CENTER - offsetX;
      const localY = y + PIXEL_CENTER - offsetY;
      const cornerX = Math.max(
        radius - localX,
        localX - (bounds.width - radius),
        0,
      );
      const cornerY = Math.max(
        radius - localY,
        localY - (bounds.height - radius),
        0,
      );
      const outsideMaterial =
        localX <= ANTIALIAS_INSET ||
        localX >= bounds.width - ANTIALIAS_INSET ||
        localY <= ANTIALIAS_INSET ||
        localY >= bounds.height - ANTIALIAS_INSET ||
        (cornerX > 0 &&
          cornerY > 0 &&
          cornerX ** 2 + cornerY ** 2 >= (radius - ANTIALIAS_INSET) ** 2);
      if (!outsideMaterial) {
        const imageX = left - image.x + x;
        const imageY = top - image.y + y;
        const start = (imageY * image.width + imageX) * channels;
        pixels.push(...data.subarray(start, start + channels));
        positions.push(y * width + x);
      }
    }
  }
  return { width, height, channels: pixels, positions };
}

// The swatches are visible together. Capture their rendered state in one
// screenshot so each swatch can be compared using its own pixel coordinates.
async function materialPixels(
  context: BrowserCommandContext,
  selectors: readonly string[],
): Promise<MaterialPixels[]> {
  if (selectors.length === 0) {
    return [];
  }
  await context.iframe.locator("html").evaluate(async () => {
    await document.fonts.ready;
  });
  const materials = await Promise.all(
    selectors.map(async (selector) => {
      const material = context.iframe.locator(selector);
      const radius = await material.evaluate((element) => {
        if (
          !element.checkVisibility({
            visibilityProperty: true,
            contentVisibilityAuto: true,
          })
        ) {
          throw new Error("The material is not visible");
        }
        const { left, top, right, bottom } = element.getBoundingClientRect();
        if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) {
          throw new Error("The material does not fit within the test frame");
        }
        return Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
      });
      const bounds = await boxOfNow(material);
      if (bounds.width === 0 || bounds.height === 0) {
        throw new Error("The material has no bounds");
      }
      return { bounds, radius };
    }),
  );
  const x = Math.floor(Math.min(...materials.map(({ bounds }) => bounds.x)));
  const y = Math.floor(Math.min(...materials.map(({ bounds }) => bounds.y)));
  const right = Math.ceil(
    Math.max(...materials.map(({ bounds }) => bounds.x + bounds.width)),
  );
  const bottom = Math.ceil(
    Math.max(...materials.map(({ bounds }) => bounds.y + bounds.height)),
  );
  const clip = { x, y, width: right - x, height: bottom - y };
  const png = await context.page.screenshot({ clip, scale: "css" });
  const { data, info } = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== clip.width || info.height !== clip.height) {
    throw new Error("The materials do not fit within the viewport");
  }
  const image = { ...clip, data, channels: info.channels };
  return materials.map(({ bounds, radius }) =>
    pixelsInMaterial(image, bounds, radius),
  );
}

export { type MaterialPixels, materialPixels };
