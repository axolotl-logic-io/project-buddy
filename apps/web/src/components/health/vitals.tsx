import Link from "next/link";
import type { JSX } from "react";
import { CircleProgress } from "@/components/experience/experience-card.tsx";
import { EXPERIENCE_ID } from "@/components/experience/experience-id.ts";
import { Icon } from "@/components/ui/icon.tsx";
import type { Experience } from "@/experience/experience.ts";
import { MAX_HEALTH } from "@/health/health.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";

// The user's health and experience as two bars, each with its name before
// it and its value after, then their circle's title, the experience the
// next circle needs and a link to Profile. Every part keeps its size as
// the values change, so nothing around it moves.
function Vitals({
  health,
  experience,
}: {
  readonly health: number;
  readonly experience: Experience;
}): JSX.Element {
  const { circle, title, nextCircleStart } = experience;
  return (
    <>
      <div className="vitals">
        <span className="vital-label" data-kind="health">
          <Icon className="text-health" name="heart" />
          {HEALTH_COPY.health}
        </span>
        <meter
          aria-label={HEALTH_COPY.health}
          className="health-bar"
          max={MAX_HEALTH}
          min={0}
          value={health}
        />
        <span className="vital-value">
          <strong className="text-health">{formatCount(health)}</strong>{" "}
          <span className="text-muted">{HEALTH_COPY.outOf}</span>
        </span>
        <span className="vital-label" data-kind="experience">
          <Icon className="text-experience" name="sparkle" />
          {HEALTH_COPY.circle(circle)}
        </span>
        <CircleProgress experience={experience} />
        <span className="vital-value">
          <strong className="text-experience">
            {formatCount(experience.experience)}
          </strong>{" "}
          <span className="text-muted">{HEALTH_COPY.experienceUnit}</span>
        </span>
      </div>
      <p className="text-muted text-sm">
        {HEALTH_COPY.standing(
          title,
          nextCircleStart - experience.experience,
          circle + 1,
        )}{" "}
        <Link className="text-link" href={`/profile#${EXPERIENCE_ID}`}>
          {HEALTH_COPY.profileLink}
        </Link>
      </p>
    </>
  );
}

export { Vitals };
