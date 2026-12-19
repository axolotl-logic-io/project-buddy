import type { JSX } from "react";
import { ComingUp } from "@/server/views/home/coming-up.tsx";
import type {
  ComingDate,
  PropheciesPassages,
} from "@/shared/contracts/passages/dates.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const NO_PASSAGES: PropheciesPassages = {
  choices: [],
  defaultPassage: undefined,
};

const THESIS = {
  id: grimoireIdFixture("5d2a8c4e-1b7f-4e3a-9c6d-8f0b2e4a6c1d"),
  name: "Thesis",
};

const DEADLINES = PASSAGE_ID.parse("2f6b9d1e-4c8a-4e7b-b3d5-1a9c7e2f4b6d");

const TODAY = "2026-11-30";

const DATE_PASSAGES: PropheciesPassages = {
  choices: [
    {
      questId: THESIS.id,
      grimoireName: THESIS.name,
      id: DEADLINES,
      name: "Deadlines",
      today: TODAY,
    },
  ],
  defaultPassage: DEADLINES,
};
function comingUpFixture({
  DATES,
}: {
  readonly DATES: readonly ComingDate[];
}): JSX.Element {
  return <ComingUp dates={DATES} passages={NO_PASSAGES} />;
}

function comingUp2Fixture(): JSX.Element {
  return <ComingUp dates={[]} passages={NO_PASSAGES} />;
}

function comingUp3Fixture({
  DATES,
  longDate,
}: {
  readonly DATES: readonly ComingDate[];
  readonly longDate: ComingDate;
}): JSX.Element {
  return <ComingUp dates={[...DATES, longDate]} passages={DATE_PASSAGES} />;
}

function comingUp4Fixture({
  DATES,
}: {
  readonly DATES: readonly ComingDate[];
}): JSX.Element {
  return <ComingUp dates={DATES} passages={DATE_PASSAGES} />;
}

export {
  comingUp2Fixture,
  comingUp3Fixture,
  comingUp4Fixture,
  comingUpFixture,
  DEADLINES,
  THESIS,
  TODAY,
};
