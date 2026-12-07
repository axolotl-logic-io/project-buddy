// Maps a refused release write from either Next's text response or a
// server error digest to the message used by the action's existing feedback.
import { userMessage } from "@/errors/app-error.ts";

function updatingMessage(error: unknown): string | undefined {
  if (
    error instanceof Error &&
    (error.message === "updating" ||
      ("digest" in error && error.digest === "updating"))
  ) {
    return userMessage("updating");
  }
  return undefined;
}

// Other errors retain the action's existing handling.
async function withUpdateFeedback<T>(
  action: () => Promise<T>,
  refused: (message: string) => T,
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    const message = updatingMessage(error);
    if (message === undefined) {
      throw error;
    }
    return refused(message);
  }
}

export { updatingMessage, withUpdateFeedback };
