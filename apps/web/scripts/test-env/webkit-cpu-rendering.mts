// The launch environment that has WebKit paint with Skia's CPU rasterizer,
// for the Vitest browser tests (vitest.browser-provider.mts) and the system
// tests' webkit project (playwright.config.ts).
//
// With no GPU, as on the CI runners and in Docker, Linux WebKit (WPE)
// otherwise paints through Skia's GPU backend on Mesa's software OpenGL
// (llvmpipe), and each animation frame waits for the one before it to be
// painted. Painting the themed pages that way takes seconds after each
// render, so the first click after it, which waits for two frames with its
// target still, waits too: up to 12.7 s in a browser test on CI (#1263). In
// Linux WebKit at half a CPU, the first 10 frames after a render took
// 1550-2538 ms that way and 402-678 ms with the CPU rasterizer. In the
// Playwright Linux image at 4 CPUs, the @webkit system tests ran in
// 38.4-42.7 s that way and 29.1-30.4 s with it (#1275). Chromium, Firefox
// and macOS WebKit don't read the variable.

import { inheritedEnvironment } from "../../../../scripts/node-environment.ts";

// The variable that has WebKit paint with Skia's CPU rasterizer.
const WEBKIT_CPU_RENDERING = { WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" };

// This process's environment, with WebKit painting on the CPU. A browser
// launched with env sees only env, so it keeps this process's too.
function cpuRenderingEnvironment(): NodeJS.ProcessEnv {
  return { ...inheritedEnvironment(), ...WEBKIT_CPU_RENDERING };
}

export { cpuRenderingEnvironment, WEBKIT_CPU_RENDERING };
