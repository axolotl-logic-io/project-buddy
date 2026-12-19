import type { JSX } from "react";
import CreditsPage from "@/app/credits/page.tsx";
import NotFound from "@/app/not-found.tsx";

function creditsPageFixture(): JSX.Element {
  return <CreditsPage />;
}

function notFoundFixture(): JSX.Element {
  return <NotFound />;
}

export { creditsPageFixture, notFoundFixture };
