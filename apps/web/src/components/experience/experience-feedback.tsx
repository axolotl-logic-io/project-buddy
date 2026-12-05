"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Notice } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { FeedbackTotals } from "@/experience/experience-store.ts";
import type { UserId } from "@/ids.ts";
import { experienceSound, playSound } from "@/sounds/sound-effects.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";

interface ExperienceSnapshot extends FeedbackTotals {
  readonly user: UserId;
}

interface ExperienceGain {
  readonly revision: number;
  readonly experience: number;
  readonly healing: number;
  readonly damage: number;
}

const GAIN_DISPLAY_MS = 2500;
const ExperienceContext = createContext<
  ((snapshot: ExperienceSnapshot | undefined) => void) | undefined
>(undefined);
ExperienceContext.displayName = "Experience";

// Keep the previous total in the shared site layout so replacing a route's header
// preserves the baseline. The first total for each account sets that baseline.
// Gains share one notice. Only experience gains play a sound.
function ExperienceFeedback({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const previousRef = useRef<ExperienceSnapshot | undefined>(undefined);
  const [gain, setGain] = useState<ExperienceGain | undefined>(undefined);
  const report = useCallback(
    (snapshot: ExperienceSnapshot | undefined): void => {
      const before = previousRef.current;
      previousRef.current = snapshot;
      if (snapshot === undefined || before?.user !== snapshot.user) {
        setGain(undefined);
        return;
      }
      const experience = snapshot.experience - before.experience;
      let healing = 0;
      let damage = 0;
      if (snapshot.checkOffs > before.checkOffs) {
        healing = Math.max(0, snapshot.healing - before.healing);
        damage = Math.max(0, snapshot.damage - before.damage);
      }
      if (experience > 0 || healing > 0 || damage > 0) {
        setGain((previous) => ({
          revision: (previous?.revision ?? 0) + 1,
          experience,
          healing,
          damage,
        }));
        if (experience > 0) {
          playSound(experienceSound(before.experience, snapshot.experience));
        }
      } else if (experience < 0 || snapshot.checkOffs < before.checkOffs) {
        setGain(undefined);
      }
    },
    [],
  );

  useEffect(() => {
    if (gain === undefined) {
      return;
    }
    const timeout = setTimeout(() => {
      setGain(undefined);
    }, GAIN_DISPLAY_MS);
    return (): void => {
      clearTimeout(timeout);
    };
  }, [gain]);

  return (
    <ExperienceContext value={report}>
      {children}
      <div
        aria-label={EXPERIENCE_COPY.heading}
        className="experience-feedback"
        role="status"
      >
        {gain !== undefined && (
          <Notice key={gain.revision}>
            {gain.experience > 0 && (
              <span className="icon-line text-experience">
                <Icon name="sparkle" />
                {EXPERIENCE_COPY.worth(gain.experience)}
              </span>
            )}
            {gain.healing > 0 && (
              <span className="text-health">
                {EXPERIENCE_COPY.healthRestored(gain.healing)}
              </span>
            )}
            {gain.damage > 0 && (
              <span className="text-damage">
                {EXPERIENCE_COPY.damageDealt(gain.damage)}
              </span>
            )}
          </Notice>
        )}
      </div>
    </ExperienceContext>
  );
}

// The signed-in header already reads experience after saves and replies.
function ReportExperienceTotal({
  snapshot,
}: {
  readonly snapshot?: ExperienceSnapshot;
}): null {
  const report = use(ExperienceContext);
  useEffect(() => {
    report?.(snapshot);
  }, [report, snapshot]);
  return null;
}

export { ExperienceFeedback, ReportExperienceTotal };
