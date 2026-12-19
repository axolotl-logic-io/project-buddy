import type { JSX } from "react";
import { LocalTime } from "@/client/shared/local-time.tsx";

const INSTANT = new Date("2026-10-13T00:16:00Z");
function localTimeFixture(): JSX.Element {
  return <LocalTime dateTime={INSTANT} detail="day" />;
}

function localTime2Fixture(): JSX.Element {
  return <LocalTime dateTime={INSTANT} detail="minute" />;
}

export { INSTANT, localTime2Fixture, localTimeFixture };
