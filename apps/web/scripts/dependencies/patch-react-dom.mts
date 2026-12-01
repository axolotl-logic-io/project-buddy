// Hiding an Activity that hasn't hydrated yet, as the router does to the
// page it leaves, hides every DOM sibling after the Activity up to the end
// of its Suspense boundary, not just the Activity's own content: React DOM
// stops at a Suspense end marker but walks past the Activity's. Leaving a
// page whose header slot hadn't hydrated left the next page blank (#1315).
// Apply React's fix (facebook/react#37814) to the React DOM that Next
// bundles. Remove this loader once Next bundles a React with the fix: the
// build fails here when the patched code changes.
import { join } from "node:path";
import {
  applyDependencyPatch,
  type LoaderContext,
} from "./dependency-patch.mts";

const DEVELOPMENT_BUILD = /\.development\.js$/u;

function patchReactDom(this: LoaderContext, source: string): string {
  let build = "production";
  if (DEVELOPMENT_BUILD.test(this.resourcePath)) {
    build = "development";
  }
  return applyDependencyPatch(
    this,
    source,
    join(import.meta.dirname, `react-dom-activity-${build}.patch`),
    `React DOM ${build} Activity hiding`,
  );
}

export default patchReactDom;
