import type { Locator } from "@playwright/test";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function boxOfNow(target: Locator): Promise<Box> {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error(`No visible box for ${target.toString()}`);
  }
  return box;
}

export { type Box, boxOfNow };
