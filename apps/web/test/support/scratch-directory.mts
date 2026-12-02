import { mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import { cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const CHECKOUT_SCRATCH = fileURLToPath(
  new URL("../../../../.test-scratch/", import.meta.url),
);
const SUITE_OUTBOX = fileURLToPath(
  new URL("../../test-email-outbox/", import.meta.url),
);
const LABEL = /^[a-z0-9-]+$/u;
const SCRATCH_PREFIX = "buddy-scratch-";

function isInside(directory: string, parent: string): boolean {
  const path = relative(parent, directory);
  return (
    path !== "" &&
    path !== ".." &&
    !path.startsWith(`..${sep}`) &&
    !isAbsolute(path)
  );
}

// Make an isolated fixture directory. The caller owns its lifetime. Next.js
// and Playwright fixtures can opt into the checkout's tools and dependencies.
// The checkout scratch area sits above the app glob and Git ignores it.
function scratchDirectory(
  label: string,
  { inCheckout = false }: { inCheckout?: boolean } = {},
): string {
  if (!LABEL.test(label)) {
    throw new Error(`Invalid scratch directory label: ${label}`);
  }
  let parent = realpathSync(tmpdir());
  if (inCheckout === true) {
    mkdirSync(CHECKOUT_SCRATCH, { recursive: true });
    parent = CHECKOUT_SCRATCH;
  }
  return mkdtempSync(join(parent, `${SCRATCH_PREFIX}${label}-`));
}

function isScratchPath(directory: string): boolean {
  const temporary = realpathSync(tmpdir());
  return [temporary, CHECKOUT_SCRATCH].some(
    (parent) =>
      isInside(directory, parent) &&
      relative(parent, directory).startsWith(SCRATCH_PREFIX),
  );
}

// Create a fixture's subdirectory or open the run's configured email outbox.
function ensureScratchDirectory(path: string): void {
  const directory = resolve(path);
  if (!(isScratchPath(directory) || isInside(directory, SUITE_OUTBOX))) {
    throw new Error(`Directory is outside test scratch space: ${directory}`);
  }
  mkdirSync(directory, { recursive: true });
}

// Copy files or trees into a fixture directory made by scratchDirectory.
async function copyScratchTree(
  source: string,
  destination: string,
  { verbatimSymlinks = false }: { verbatimSymlinks?: boolean } = {},
): Promise<void> {
  const directory = resolve(destination);
  if (!isScratchPath(directory)) {
    throw new Error(
      `Copy destination is outside test scratch space: ${directory}`,
    );
  }
  await cp(source, directory, { recursive: true, verbatimSymlinks });
}

export { copyScratchTree, ensureScratchDirectory, scratchDirectory };
