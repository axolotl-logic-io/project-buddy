import type { JSX } from "react";
import { ExperienceFeedback } from "@/client/features/experience/experience-feedback.tsx";

function experienceFeedbackFixture(header: JSX.Element): JSX.Element {
  return <ExperienceFeedback>{header}</ExperienceFeedback>;
}

function experienceFeedbackWithRouteFixture({
  route,
  header,
}: {
  readonly route: string;
  readonly header: JSX.Element;
}): JSX.Element {
  return (
    <ExperienceFeedback>
      <div key={route}>{header}</div>
    </ExperienceFeedback>
  );
}

export { experienceFeedbackFixture, experienceFeedbackWithRouteFixture };
