import { settle } from "./stable/in-page.ts";

const SETTLE_TIMEOUT_MS = 3000;

// Once every finite animation on the target and its descendants has finished.
async function animationsSettled(
  target: Element | Document,
  what: string,
): Promise<void> {
  await settle({ target, description: what, timeout: SETTLE_TIMEOUT_MS });
}

export { animationsSettled };
