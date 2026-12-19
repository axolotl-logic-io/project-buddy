import type { JSX } from "react";
import { PageError } from "@/client/features/site/page-error.tsx";
import { PageHeader } from "@/client/features/site/page-header.tsx";
import { TrailBand } from "@/server/views/site/trail-band.tsx";

const FAILURE = Object.assign(new Error("failed"), { digest: "unknown" });
function pageErrorFixture({
  noRetry,
}: {
  readonly noRetry: () => void;
}): JSX.Element {
  return <PageError error={FAILURE} retry={noRetry} />;
}

function pageError2Fixture({
  noRetry,
}: {
  readonly noRetry: () => void;
}): JSX.Element {
  return (
    <>
      <PageHeader trail={<TrailBand items={[{ label: "Settings" }]} />} />
      <main>
        <PageError error={FAILURE} retry={noRetry} />
      </main>
    </>
  );
}

export { pageError2Fixture, pageErrorFixture };
