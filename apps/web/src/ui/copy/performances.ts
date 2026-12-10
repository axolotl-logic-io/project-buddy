import { formatCount } from "./count.ts";
import { LISTS_COPY } from "./lists.ts";

const PERFORMANCE_COPY = {
  message: "Message",
  send: "Send",
  signedOut: "Your session ended. Sign in again to continue.",
  signIn: "Sign in again",
  failed: "The reply could not be saved. Try again.",
  retry: "Retry reply",
  working: "Saving…",
  start: "Perform",
  stop: "Stop",
  unavailable: "This performance is unavailable.",
  required: "Start a performance to send a message.",
  unnamed: "Quest member",
  closing: (rite: string, count: number): string =>
    `${rite} ends. ${LISTS_COPY.imprintCount(count)} added.`,
  refused: (limit: number): string =>
    `Use 1 to ${formatCount(limit)} characters for each imprint.`,
} as const;

export { PERFORMANCE_COPY };
