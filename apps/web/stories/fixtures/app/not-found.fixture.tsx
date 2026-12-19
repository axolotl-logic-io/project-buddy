import type { JSX } from "react";
import NotFound from "@/app/not-found.tsx";
import { PageNotFound } from "@/server/views/site/page-not-found.tsx";
import { userMessage } from "@/shared/contracts/app-error.ts";

function notFoundFixture(): JSX.Element {
  return <NotFound />;
}

function pageNotFoundFixture(): JSX.Element {
  return <PageNotFound message={userMessage("not-found")} />;
}

export { notFoundFixture, pageNotFoundFixture };
