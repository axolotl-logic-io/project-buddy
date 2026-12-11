import type { JSX, ReactNode } from "react";
import { EXPERIENCE_ID } from "@/components/experience/experience-id.ts";
import { ProgressRing } from "@/components/experience/progress-ring.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { Panel } from "@/components/ui/panel.tsx";
import { ProgressBar } from "@/components/ui/progress-bar.tsx";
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
    <p className="text-(color:--ring-ink) relative grid size-28 shrink-0 place-items-center sm:size-33">
      <ProgressRing experience={experience} />
      <span className="text-(color:--label-ink) absolute top-1/5 font-extrabold text-xs uppercase tracking-widest">
        {EXPERIENCE_COPY.circleLabel}
      </span>{" "}
      <span className="circle-number font-(family-name:--numeral-font) relative font-bold text-5xl lining-nums tabular-nums leading-none">
        {formatCount(experience.circle)}
      </span>
    </p>
  );
}

// The bar toward the next circle.
function CircleProgress({
  experience,
  compact = false,
}: {
  readonly experience: Experience;
  readonly compact?: boolean;
}): JSX.Element {
  let size = "mt-2 h-3.5";
  if (compact === true) {
    size = "h-2.5";
  }
  const { circle, circleStart, nextCircleStart } = experience;
  return (
    <ProgressBar
      tone="experience"
      aria-label={EXPERIENCE_COPY.progressLabel(circle + 1)}
      className={size}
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
    <Panel
      as="section"
      aria-label={EXPERIENCE_COPY.heading}
      className="flex flex-col items-center gap-4 text-center sm:flex-row sm:gap-6 sm:text-start"
      id={EXPERIENCE_ID}
    >
      <CircleRing experience={experience} />
      <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-2 sm:items-start">
        {children}
        <p className="text-(color:--hud-gold) rounded-full bg-(--hud-ink) px-3 py-0.5 font-extrabold text-xs uppercase tracking-circle-title">
          {title}
        </p>
        <CircleProgress experience={experience} />
        <p className="flex w-full flex-wrap justify-between gap-x-3 text-sm [&>strong]:text-experience">
          <strong>{EXPERIENCE_COPY.experience(experience.experience)}</strong>{" "}
          <span className="text-muted">
            {EXPERIENCE_COPY.toNext(
              nextCircleStart - experience.experience,
              circle + 1,
            )}
          </span>
        </p>
        {next !== undefined && (
          <p className="flex items-start gap-2 text-muted text-sm">
            <Icon name="flag" />
            {EXPERIENCE_COPY.nextTitle(next.title, next.circle)}
          </p>
        )}
      </div>
    </Panel>
  );
}

export { CircleProgress, ExperienceCard };
