// next/server's `after()` in server tests. Next's own throws outside a
// request's scope, which a server test that calls a route handler or Server
// Action has none of. This one starts each task at once and keeps its
// promise, so a test can await afterTasksDone() before it reads what the
// tasks save, such as a sign-in email, and the setup file (vitest.server-setup.ts)
// awaits it before cleanup, so no task outlives its test.

// What `after()` takes: a task to run, or a promise already running.
type AfterTask<Result> = Promise<Result> | (() => Result | Promise<Result>);

// The tasks started in this test and not yet awaited by afterTasksDone.
let pending: Promise<void>[] | undefined;

function beginAfterTasks(): void {
  pending = [];
}

function pendingTasks(): Promise<void>[] {
  if (pending === undefined) {
    throw new Error("After tasks are only available during a server test");
  }
  return pending;
}

// A task that fails is logged by the app. We only need it to settle.
function ignoreOutcome(): void {
  // Only that the task has settled matters.
}

// The task, running.
function run<Result>(task: AfterTask<Result>): Promise<Result> {
  if (typeof task === "function") {
    return Promise.resolve().then(task);
  }
  return task;
}

// Runs task now, and keeps it for afterTasksDone.
function after<Result>(task: AfterTask<Result>): void {
  pendingTasks().push(run(task).then(ignoreOutcome, ignoreOutcome));
}

// Settles once every task started so far, and any they start, has settled.
async function afterTasksDone(): Promise<void> {
  const started = pendingTasks().splice(0);
  if (started.length === 0) {
    return;
  }
  await Promise.all(started);
  await afterTasksDone();
}

async function endAfterTasks(): Promise<void> {
  await afterTasksDone();
  pending = undefined;
}

export { after, afterTasksDone, beginAfterTasks, endAfterTasks };
