import type { JSX } from "react";
import { GrimoireSettings } from "@/client/features/grimoires/grimoire-settings.tsx";
import { FOX_GRIMOIRE } from "../app/grimoire-pages.fixture.ts";

function grimoireSettingsFixture(): JSX.Element {
  return <GrimoireSettings quest={FOX_GRIMOIRE} />;
}

function grimoireSettings2Fixture(): JSX.Element {
  return <GrimoireSettings quest={{ ...FOX_GRIMOIRE, life: true }} />;
}

export { grimoireSettings2Fixture, grimoireSettingsFixture };
