// Installed app assets, sound effects and the licences Credits links to
// remain public.

import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { describe, expect, test } from "vitest";
import { SOUNDS } from "@/client/features/sounds/sound-effects.ts";
import { config } from "@/proxy.ts";
import { APP_ICONS } from "@/shared/presentation/web-app.ts";

const PUBLIC_FILES: readonly string[] = [
  "/manifest.webmanifest",
  "/textures/ivory-vellum.webp",
  "/textures/soot-brass.webp",
  "/textures/espresso-leather.webp",
  ...Object.values(SOUNDS).map(({ file }) => file),
  "/licenses/lucide.txt",
  "/licenses/sound-effects.txt",
  APP_ICONS.small.src,
  APP_ICONS.large.src,
  APP_ICONS.apple.src,
];

describe("web app asset access", () => {
  test("public app assets, textures, sounds and licences are available without a session", () => {
    expect.hasAssertions();

    for (const path of PUBLIC_FILES) {
      expect(
        doesProxyMatch({ config, url: `http://localhost${path}` }),
        path,
      ).toBe(false);
    }
  });

  test("the pages around them still need a session", () => {
    expect.hasAssertions();

    for (const path of [
      "/",
      "/profile",
      "/settings",
      "/sw.js",
      "/iconsettings",
      "/texturesettings",
      "/soundsettings",
      "/licensesettings",
      "/api/images/private",
    ]) {
      expect(
        doesProxyMatch({ config, url: `http://localhost${path}` }),
        path,
      ).toBe(true);
    }
  });
});
