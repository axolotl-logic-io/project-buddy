import type { JSX } from "react";
import { vi } from "vitest";
import { PageError } from "@/client/features/site/page-error.tsx";
import { inPageFrame } from "../../app/page-frame.fixture.tsx";

const COPY = { navigation: "Navigation", heading: "Page" };
function pageFrameFixture(): JSX.Element {
  return <h1>{COPY.heading}</h1>;
}

function pageErrorFixture(): JSX.Element {
  return (
    <PageError
      error={new Error("Private server detail")}
      retry={vi.fn<() => void>()}
    />
  );
}

function pageFrame2Fixture({
  content,
}: {
  readonly content: JSX.Element;
}): JSX.Element {
  return (
    <>
      <header>
        <a href="/library">{COPY.navigation}</a>
      </header>
      {inPageFrame(content)}
    </>
  );
}

export { COPY, pageErrorFixture, pageFrame2Fixture, pageFrameFixture };
