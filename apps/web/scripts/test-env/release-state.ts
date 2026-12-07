import type { ReleaseState } from "../../src/release-state.ts";

const TEST_RELEASE_HEADER = "x-project-buddy-test-release";

// This replaces the Edge Config reader in the system build only. The
// browser supplies its own phase so parallel tests can share that build.
function releaseState(request?: Request): Promise<ReleaseState | undefined> {
  const phase = request?.headers.get(TEST_RELEASE_HEADER);
  if (phase === "closed" || phase === "open") {
    return Promise.resolve({
      deployment: "dpl_system",
      state: `${phase}:dpl_system`,
    });
  }
  return Promise.resolve(undefined);
}

export { releaseState, TEST_RELEASE_HEADER };
