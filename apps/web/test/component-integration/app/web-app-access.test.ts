// Installed app assets remain public.

import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { expect, test } from "vitest";
import { config } from "@/middleware.ts";
import { APP_ICONS } from "@/ui/web-app.ts";

const PUBLIC_FILES: readonly string[] = [
  "/manifest.webmanifest",
  "/textures/ivory-vellum.webp",
  "/textures/soot-brass.webp",
  "/textures/espresso-leather.webp",
  APP_ICONS.small.src,
  APP_ICONS.large.src,
  APP_ICONS.apple.src,
];

test("public app assets and appearance textures are available without a session", () => {
  for (const path of PUBLIC_FILES) {
    expect(
      doesProxyMatch({ config, url: `http://localhost${path}` }),
      path,
    ).toBe(false);
  }
});

test("the pages around them still need a session", () => {
  for (const path of [
    "/",
    "/profile",
    "/settings",
    "/sw.js",
    "/iconsettings",
    "/texturesettings",
    "/api/images/private",
  ]) {
    expect(
      doesProxyMatch({ config, url: `http://localhost${path}` }),
      path,
    ).toBe(true);
  }
});
