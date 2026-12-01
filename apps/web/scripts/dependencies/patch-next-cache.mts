// A pending fill can outlast its HTTP response and be joined after a
// write expired its tags. Apply Next's built-in expiry check before
// sharing that fill. Remove this loader when Next.js #100345 is fixed.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const VERSION = "16.5.0-rc.1";
const HUNK_HEADER = /^@@ .+ @@\n/gmu;
const ESM_PATH = /[\\/]dist[\\/]esm[\\/]/u;

interface LoaderContext {
  readonly resourcePath: string;
  readonly addDependency: (path: string) => void;
}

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
  const patchPath = join(import.meta.dirname, `next-cache-${format}.patch`);
  this.addDependency(patchPath);
  const patch = readFileSync(patchPath, "utf8");
  const hunks = patch.split(HUNK_HEADER).slice(1);
  if (hunks.length === 0) {
    throw new Error(`Missing the Next.js ${VERSION} cache patch`);
  }
  let patched = source;
  for (const hunk of hunks) {
    const lines = hunk.trimEnd().split("\n");
    // A hunk keeps its context and replaces only its removed lines.
    const before = lines
      .filter((line) => !line.startsWith("+"))
      .map((line) => line.slice(1))
      .join("\n");
    const after = lines
      .filter((line) => !line.startsWith("-"))
      .map((line) => line.slice(1))
      .join("\n");
    if (patched.split(before).length !== 2) {
      throw new Error(
        `Next.js ${VERSION} ${format} cache wrapper no longer matches the patch`,
      );
    }
    patched = patched.replace(before, after);
  }
  return patched;
}

export default patchNextCache;
