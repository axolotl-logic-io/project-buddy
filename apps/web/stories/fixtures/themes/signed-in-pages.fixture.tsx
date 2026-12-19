import type { JSX } from "react";
import { HeaderPanel } from "@/client/features/site/header-panel-control.tsx";
import { FOX_GRIMOIRE } from "../app/grimoire-pages.fixture.ts";
import { inPageFrame } from "../app/page-frame.fixture.tsx";
import { siteHeaderAt } from "../app/site-header.fixture.tsx";

const QUEST_PATH = ["grimoires", FOX_GRIMOIRE.id] as const;
async function grimoireLayoutFixture(
  content: JSX.Element,
): Promise<JSX.Element> {
  return (
    <HeaderPanel>
      {await siteHeaderAt(QUEST_PATH)}
      {inPageFrame(content)}
    </HeaderPanel>
  );
}

export { grimoireLayoutFixture };
