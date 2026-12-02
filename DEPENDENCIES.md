# Dependency security overrides

Run `mise run audit:dependencies` to audit the workspace lockfile locally.
The audit includes development tools because the Vercel CLI runs preview and
production builds. The **Dependency audit** workflow runs daily and on lockfile
changes pushed to `integration` or `main`. It opens or updates an issue for
findings at any severity. On pull requests, the required `lint` job fails
when npm finds a high or critical advisory anywhere in the lockfile.
GitHub Dependency Review also checks dependencies introduced by the pull request.

## Vercel CLI

Vercel's CLI, pinned in `apps/web/package.json`, pins vulnerable transitive
packages. The root `package.json` scopes security overrides to **Vercel's
subtree**, not to the site's runtime or the other apps.

| Dependency | Replacement | Reason |
| --- | --- | --- |
| `@vercel/cli-config` | 0.4.0 | The release Vercel's CLI uses, in place of 0.3.1, which `@vercel/blob` and `@vercel/sandbox` reach through older `@vercel/oidc` pins. It only adds exports and depends on a patched zod. |
| `@vercel/nft` | 1.11.5 | Uses glob 14, which fixes the AbortSignal traversal bypass, and minimatch 11. |
| `ajv` | 8.20.0 | Fixes the `$data` regular-expression denial of service. |
| Vulnerable `esbuild` 0.27/0.28 releases | 0.28.2 | Fixes the Windows development-server file disclosure; unaffected pins stay as they are. |
| `js-yaml` | 4.3.2 | Fixes YAML merge/alias denial-of-service cases without moving to v5. |
| `minimatch` 7 to 11.0.0 | 11.0.9 | Fixes pathological wildcard, extglob and globparts matching. No 10.x release fixes the globparts case. The one direct caller, `@vercel/python-analysis`, uses `match()`, which v11 keeps. |
| `path-to-regexp` v6 / v8 | 6.3.0 / 8.4.2 | Fixes routing regular-expression denial of service while preserving each consumer's major API. |
| `smol-toml` | 1.9.1 | Fixes malformed-input and long-comment denial of service. |
| `undici` below 6.29.1 | 6.29.1 | Fixes HTTP, cookie and WebSocket vulnerabilities and drops the vulnerable `@fastify/busboy` that undici 5 bundles. It crosses v5 to v6 because the old pins have no complete backport. Unaffected v6/v7/v8 consumers keep their versions. |
| `zod` below 4.6.6 | 4.6.7 | Fixes memory exhaustion while validating large arrays. Every zod 3 release is affected. `@vercel/backends` and `@vercel/python-analysis` pin zod 3.22.4, and their schemas use only APIs that zod 4 keeps, including the one-argument `z.record()`. |

The following overrides address the `tar` advisories from issue #1380,
including GHSA-7c32-79xj-j3jp, which requires `tar` 8.0.2 or later.

| Dependency | Replacement | Parent to watch |
| --- | --- | --- |
| `@vercel/fun` | 1.4.1 | Remove the override when Vercel's `@vercel/cli-support` pins a release that replaces `tar` with `modern-tar` or uses a patched `tar`. |
| `tar` under `@vercel/container` | 8.0.5 | Remove the override when `@vercel/container` ships a patched archive library and Vercel's CLI adopts that release. |
| `tar` under `@mapbox/node-pre-gyp` | 8.0.5 | Remove the override when `@mapbox/node-pre-gyp` accepts a patched `tar` and `@vercel/nft` resolves that release. |

The compatibility-sensitive replacements are `undici`, `zod`, `minimatch` and
`@vercel/nft`. When changing them, resolve the dependencies from Vercel's own
packages (not from a possibly different hoisted copy) and check:

- Vercel's HTTP client, as `@vercel/node` and `@vercel/cli-support` resolve
  it, sends multipart form data, follows a redirect, supports `request` with an
  `Agent`, and constructs a `ProxyAgent`, against a loopback-only test server.
- `@vercel/python-analysis` discovers a `pyproject.toml` project, parses a
  requirements file, and validates and rejects a Pipfile. Load its CommonJS
  build: the ES module build fails to import `fs-extra` on its own.
- `@vercel/backends` loads.
- `@vercel/nft` traces the files that a wildcard `path.join` reads.
- Vercel's static-config reader extracts a valid config, returns null without
  one, and rejects an invalid config. Use an in-memory `ts-morph` project so
  the disk-based fast path fails and Vercel exercises its parser fallback.
- The CLI starts and exposes the deployment options (`--version`,
  `deploy --help`). Do not deploy or connect to production to test dependencies.

When Vercel updates its pins, remove overrides individually and verify
`npm ci`, `npm ls --all`, `npm audit`, `mise run lint` and `mise run test`. Do not
use `npm audit fix --force`: its proposed Vercel version change is not a
compatibility-tested upgrade.

npm keeps a version that the lockfile already records even when a new override
rules it out, and `npm ls` then reports it as invalid. To apply a changed
override, delete the affected entries from `package-lock.json` and run
`npm install` again.

## drizzle-kit

The root `package.json` also overrides `esbuild` to `^0.25.12` under
`@esbuild-kit/core-utils`, which drizzle-kit pulls in, to clear
GHSA-67mh-4wv8-2f99. drizzle-kit doesn't load `@esbuild-kit` when it runs.

## React Doctor license

React Doctor 0.9.23 is a development tool. Its modified MIT license permits
local and CI linting. It requires permission to use the software as input
for model training or improvement, or to sell or offer it as a paid service.
Biome's SPDX parser rejects the package's license-file metadata. The tool
has its own workspace manifest so the license check can require the reviewed
React Doctor release there. Biome checks the app and root manifests as usual.
