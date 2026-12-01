// A pending fill can outlast its HTTP response and be joined after a
// write expired its tags. Apply Next's built-in expiry check before
// sharing that fill. Remove this loader when Next.js #100345 is fixed.
import { join } from "node:path";
import {
  applyDependencyPatch,
  type LoaderContext,
} from "./dependency-patch.mts";

const VERSION = "16.4.6";
const ESM_PATH = /[\\/]dist[\\/]esm[\\/]/u;

function patchNextCache(this: LoaderContext, source: string): string {
  if (!source.includes(`const nextVersion = "${VERSION}";`)) {
    throw new Error(
      `Review the Next.js ${VERSION} cache patch before upgrading`,
    );
  }
  let format = "commonjs";
  if (ESM_PATH.test(this.resourcePath)) {
    format = "esm";
  }
  return applyDependencyPatch(
    this,
    source,
    join(import.meta.dirname, `next-cache-${format}.patch`),
    `Next.js ${VERSION} ${format} cache wrapper`,
  );
}

export default patchNextCache;
