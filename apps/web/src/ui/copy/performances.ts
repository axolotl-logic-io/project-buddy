import type { ListType } from "@/lists/list.ts";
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
  starting: "Starting performance…",
  stop: "Stop",
  unavailable: "This performance is unavailable.",
  required: "Start a performance to send a message.",
  unnamed: "Quest member",
  closing: (rite: string, count: number, type: ListType): string =>
    `${rite} ends. ${LISTS_COPY.itemCount(type, count)} added.`,
  refused: (limit: number, type: ListType): string =>
    `Use 1 to ${formatCount(limit)} characters for each ${LISTS_COPY.itemName(type)}.`,
} as const;

export { PERFORMANCE_COPY };
