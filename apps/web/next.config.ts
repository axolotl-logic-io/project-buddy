import type { NextConfig } from "next";
import { isSystemTestBuild } from "./src/env.ts";

const NEXT_CACHE_WRAPPER =
  /next\/dist\/(?:esm\/)?server\/use-cache\/use-cache-wrapper\.js$/u;

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // `next dev` would otherwise write its Next.js rules into apps/web/AGENTS.md
  // whenever it detects an AI coding agent. The agent rules live in the root
  // AGENTS.md instead.
  agentRules: false,
  // Keep the incoming RSC header so the request gate can distinguish a
  // client navigation from a document request. Keeping the original bind
  // address also lets complete-page rewrites stay on the development origin.
  skipProxyUrlNormalize: true,
  experimental: {
    // Two root layouts, for streamed and complete pages, leave no single
    // layout for an unmatched address: global-not-found.tsx renders it.
    globalNotFound: true,
    // Next's default, "warning", checks every page in development for an
    // instant navigation. "manual-warning" checks only segments that set
    // `instant` themselves, which is how Next's docs say to pin the level.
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
  nextConfig.experimental = {
    ...nextConfig.experimental,
    turbopackSourceMaps: false,
  };
}

export default nextConfig;
