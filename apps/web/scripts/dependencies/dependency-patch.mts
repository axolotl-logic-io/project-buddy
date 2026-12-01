// Applies a unified diff to a dependency's source as a Turbopack loader
// reads it. Each hunk is found by its text, context and removed lines,
// rather than by its line numbers, so the patch holds across builds that
// only move the code. A hunk that matches nothing, or more than one place,
// means the dependency changed: the build fails, naming what to review.
import { readFileSync } from "node:fs";

const HUNK_HEADER = /^@@ .+ @@\n/gmu;

// The loader context Turbopack passes, as far as patching needs it.
interface LoaderContext {
  readonly resourcePath: string;
  readonly addDependency: (path: string) => void;
}

// Source with the patch at patchPath applied. The loader rebuilds when the
// patch file changes. subject names the patch in the errors.
function applyDependencyPatch(
  loader: LoaderContext,
  source: string,
  patchPath: string,
  subject: string,
): string {
  loader.addDependency(patchPath);
  const hunks = readFileSync(patchPath, "utf8").split(HUNK_HEADER).slice(1);
  if (hunks.length === 0) {
    throw new Error(`Missing the ${subject} patch`);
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
        `${subject}: ${loader.resourcePath} no longer matches the patch`,
      );
    }
    patched = patched.replace(before, after);
  }
  return patched;
}

export type { LoaderContext };
export { applyDependencyPatch };
