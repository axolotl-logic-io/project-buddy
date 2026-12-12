import type { NextConfig } from "next";
import { isSystemTestBuild } from "./src/env.ts";

const NEXT_CACHE_WRAPPER =
  /next\/dist\/(?:esm\/)?server\/use-cache\/use-cache-wrapper\.js$/u;

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: false,
  // The session gate needs to distinguish a segment prefetch from navigation.
  skipProxyUrlNormalize: true,
  // `next dev` would otherwise write its Next.js rules into apps/web/AGENTS.md
  // whenever it detects an AI coding agent. The agent rules live in the root
  // AGENTS.md instead.
  agentRules: false,
  experimental: {
    // `next dev` would otherwise write upgrade reminders for coding agents
    // into apps/web/AGENTS.md and check advisories at startup. Next.js
    // upgrades are deliberate changes, with advisories reported by CI audits.
    agentUpgrade: false,
    globalNotFound: true,
    // The header and page render together. Validate instant navigation only
    // for segments that explicitly opt in.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "use-cache-wrapper.js": {
        condition: {
          all: ["foreign", { path: NEXT_CACHE_WRAPPER }],
        },
        loaders: ["./scripts/dependencies/patch-next-cache.mts"],
      },
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// The build the system tests run against skips Next's type check, which the
// required CI lint job runs (`mise run lint`: `next typegen`, then
// `tsc --noEmit` over the same files and more), and writes no server source
// maps, which `next start` doesn't read. What it serves is the production
// build's.
if (isSystemTestBuild()) {
  nextConfig.typescript = { ignoreBuildErrors: true };
  nextConfig.turbopack = {
    ...nextConfig.turbopack,
    resolveAlias: {
      "@/release-state.ts": "./scripts/test-env/release-state.ts",
    },
  };
  nextConfig.experimental = {
    ...nextConfig.experimental,
    turbopackSourceMaps: false,
  };
}

export default nextConfig;
