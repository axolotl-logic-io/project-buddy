import type { JSX, ReactNode } from "react";
import { EXPERIENCE_ID } from "@/components/experience/experience-id.ts";
import { ProgressRing } from "@/components/experience/progress-ring.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { type Experience, nextTitleOf } from "@/experience/experience.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";

// The user's circle: its number in a ring that fills as they near the next
// circle. The ring is decoration; the words say the circle.
function CircleRing({
  experience,
}: {
  readonly experience: Experience;
}): JSX.Element {
  return (
    <p className="profile-ring">
      <ProgressRing experience={experience} />
      <span className="profile-ring-label">{EXPERIENCE_COPY.circleLabel}</span>{" "}
      <span className="profile-ring-number">
        {formatCount(experience.circle)}
      </span>
    </p>
  );
}

// The bar toward the next circle.
function CircleProgress({
  experience,
}: {
  readonly experience: Experience;
}): JSX.Element {
  const { circle, circleStart, nextCircleStart } = experience;
  return (
    <progress
      aria-label={EXPERIENCE_COPY.progressLabel(circle + 1)}
      className="profile-progress"
      max={nextCircleStart - circleStart}
      value={experience.experience - circleStart}
    />
  );
}

// The head of Profile: the user's circle and title, beside their name (the
// children), with a bar filling toward the next circle, the experience it
// still needs, and the next title to reach, if any is left.
function ExperienceCard({
  experience,
  children,
}: {
  readonly experience: Experience;
  readonly children: ReactNode;
}): JSX.Element {
  const { circle, title, nextCircleStart } = experience;
  const next = nextTitleOf(circle);
  return (
    <section
      aria-label={EXPERIENCE_COPY.heading}
      className="panel profile-card"
      id={EXPERIENCE_ID}
    >
      <FrameCorners />
      <CircleRing experience={experience} />
      <div className="profile-card-body">
        {children}
        <p className="profile-title">{title}</p>
        <CircleProgress experience={experience} />
        <p className="profile-standing">
          <strong>{EXPERIENCE_COPY.experience(experience.experience)}</strong>{" "}
          <span className="text-muted">
            {EXPERIENCE_COPY.toNext(
              nextCircleStart - experience.experience,
              circle + 1,
            )}
          </span>
        </p>
        {next !== undefined && (
          <p className="profile-next icon-line">
            <Icon name="flag" />
            {EXPERIENCE_COPY.nextTitle(next.title, next.circle)}
          </p>
        )}
      </div>
    </section>
  );
}

export { CircleProgress, ExperienceCard };
