// The text of the error and not-found pages. Specific error messages live
// in src/errors/app-error.ts.
export const PROBLEMS_COPY = {
  errorHeading: "Something went wrong",
  // The error page's message for a failure it doesn't recognise, under the
  // heading, which already says something went wrong.
  unknownError: "Please try again later.",
  retry: "Try again",
  notFoundHeading: "Not found",
  // Any page that isn't found; a missing quest has the
  // not-found case's own message (src/errors/app-error.ts).
  pageNotFound:
    "That page can't be found. The link may be wrong, or it may have been deleted.",
  questsLink: "Quests",
} as const;
