// The quarantine: the flaky tests that CI skips on pull requests into
// integration and on pushes to it, until their flake is fixed. Release pull
// requests into main still run them. Each entry names a test, or a group,
// that carries the runner's quarantine tag: `tags: ["quarantined"]` in
// Vitest or `tag: "@quarantined"` in Playwright. A tagged group quarantines
// every test in it, and a tagged `test.each` every case.
//
// docs/project-practices-tests.md says when and how to quarantine a test.
// test/component-integration/quarantine.test.ts checks that the tags and this
// list agree, and CI's `test` job checks that each issue is still open. Keep
// this file free of imports: `mise run deploy` reads integration's copy of it.

interface QuarantinedTest {
  // The test file, from apps/web, such as "test/system/sign-in.spec.ts".
  readonly file: string;
  // The titles of the tagged test or group and the groups around it, from
  // the outermost, joined by " > ", such as "use_case_sign_out > signs out".
  readonly test: string;
  // The open GitHub issue about the flake.
  readonly issue: number;
  // The day the test was quarantined, as YYYY-MM-DD.
  readonly since: string;
}

const QUARANTINED_TESTS: readonly QuarantinedTest[] = [];

export type { QuarantinedTest };
export { QUARANTINED_TESTS };
