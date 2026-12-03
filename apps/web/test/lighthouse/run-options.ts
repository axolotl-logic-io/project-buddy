import process from "node:process";
import { RUN } from "./options.ts";

function lighthouseRun(): ReturnType<typeof RUN.parse> {
  const { BUDDY_LIGHTHOUSE: run } = process.env;
  if (run === undefined) {
    throw new Error("Start Lighthouse with mise run //apps/web:lighthouse.");
  }
  return RUN.parse(JSON.parse(run));
}

export { lighthouseRun };
