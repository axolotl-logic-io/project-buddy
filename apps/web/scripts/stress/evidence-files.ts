import { readFile } from "node:fs/promises";

// Failed runs can lack evidence files. A filesystem error needs to surface
// so a run with unreadable evidence never appears complete.
async function readEvidence(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export { readEvidence };
