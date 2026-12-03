import { z } from "zod";

const CONTEXT_MODE = z.enum(["none", "before", "after", "both", "all"]);
type ContextMode = z.infer<typeof CONTEXT_MODE>;
const STORAGE_KEY = "essay-paragraph-context";

function readContext(): ContextMode {
  try {
    return (
      CONTEXT_MODE.safeParse(localStorage.getItem(STORAGE_KEY)).data ?? "none"
    );
  } catch {
    return "none";
  }
}

function rememberContext(mode: ContextMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // The current editor still shows the selected context.
  }
}

export type { ContextMode };
export { CONTEXT_MODE, readContext, rememberContext };
