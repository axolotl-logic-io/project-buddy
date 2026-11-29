// For tests that mock a Server Action (or any async function) and wait for
// it to be called, rather than polling its mock's calls.
import type { MockInstance } from "vitest";

// A call to a held action: `called` settles with the call's arguments when
// it is made, and the call waits until `answer` gives its result.
interface HeldAction<Args extends unknown[], Result> {
  called: Promise<Args>;
  answer: (result: Result) => void;
}

// Holds action's next call. Later calls get the action's own mock
// implementation again.
function holdAction<Args extends unknown[], Result>(
  action: MockInstance<(...args: Args) => Promise<Result>>,
): HeldAction<Args, Result> {
  const called = Promise.withResolvers<Args>();
  const reply = Promise.withResolvers<Result>();
  action.mockImplementationOnce((...args: Args): Promise<Result> => {
    called.resolve(args);
    return reply.promise;
  });
  return { called: called.promise, answer: reply.resolve };
}

export { type HeldAction, holdAction };
