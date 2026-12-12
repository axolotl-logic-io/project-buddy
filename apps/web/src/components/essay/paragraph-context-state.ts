import { z } from "zod";
import { createBrowserPreferences } from "@/browser-preferences.ts";

const CONTEXT_MODE = z.enum(["none", "before", "after", "both", "all"]);
type ContextMode = z.infer<typeof CONTEXT_MODE>;
const STORAGE_KEY = "essay-paragraph-context";

const preferences = createBrowserPreferences(
  (stored) => CONTEXT_MODE.safeParse(stored).data ?? "none",
  "silent",
);

function readContext(): ContextMode {
  return preferences.decode(preferences.snapshot(STORAGE_KEY));
}

function rememberContext(mode: ContextMode): void {
  preferences.write(STORAGE_KEY, mode);
}

export type { ContextMode };
export { CONTEXT_MODE, readContext, rememberContext };
