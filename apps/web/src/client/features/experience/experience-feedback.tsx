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
import { experienceSound, playSound } from "@/client/shared/sound-effects.ts";
import type {
  FeedbackTotals,
  MonsterDamage,
  MonsterSlayings,
} from "@/shared/contracts/experience/feedback-totals.ts";
import { circleAt, titleOf } from "@/shared/domain/experience/experience.ts";
import type { UserId } from "@/shared/domain/ids.ts";
import { EXPERIENCE_COPY } from "@/shared/presentation/copy/experience.ts";
import { MonsterArt } from "@/shared/presentation/fights/monster-art.tsx";
import { FormStatus } from "@/shared/presentation/ui/form-message.tsx";
import { Icon } from "@/shared/presentation/ui/icon.tsx";

interface ExperienceSnapshot extends FeedbackTotals {
  readonly user: UserId;
}

// What one action changed, for the notice.
interface Gain {
  readonly experience: number;
  // The circle the gain reached, when it reached a new one.
  readonly circle: number | undefined;
  readonly healing: number;
  readonly damage: readonly MonsterDamage[];
  readonly slain: readonly MonsterSlayings["monster"][];
}

interface ExperienceGain extends Gain {
  readonly revision: number;
}

const GAIN_DISPLAY_MS = 2500;
const ExperienceContext = createContext<
  ((snapshot: ExperienceSnapshot | undefined) => void) | undefined
>(undefined);
ExperienceContext.displayName = "Experience";

function circleReached(before: number, after: number): number | undefined {
  const circle = circleAt(after);
  if (circle > circleAt(before)) {
    return circle;
  }
  return undefined;
}

// The damage the user dealt each monster since before, only the monsters hit.
function damageSince(
  before: readonly MonsterDamage[],
  after: readonly MonsterDamage[],
): readonly MonsterDamage[] {
  const previous = new Map(
    before.map(({ monster, amount }) => [monster.id, amount]),
  );
  return after.flatMap(({ monster, amount }) => {
    const dealt = amount - (previous.get(monster.id) ?? 0);
    if (dealt > 0) {
      return [{ monster, amount: dealt }];
    }
    return [];
  });
}

function slainSince(
  before: readonly MonsterSlayings[],
  after: readonly MonsterSlayings[],
): readonly MonsterSlayings["monster"][] {
  const previous = new Map(
    before.map(({ monster, count }) => [monster.id, count]),
  );
  return after.flatMap(({ monster, count }) => {
    if (count > (previous.get(monster.id) ?? 0)) {
      return [monster];
    }
    return [];
  });
}

// Healing and damage count only after the user's own check-off or word save,
// so a replay that moves them for another reason stays quiet.
function gainBetween(before: FeedbackTotals, after: FeedbackTotals): Gain {
  const acted =
    after.checkOffs > before.checkOffs || after.wordSaves > before.wordSaves;
  let healing = 0;
  let damage: readonly MonsterDamage[] = [];
  if (acted) {
    healing = Math.max(0, after.healing - before.healing);
    damage = damageSince(before.damage, after.damage);
  }
  return {
    experience: after.experience - before.experience,
    circle: circleReached(before.experience, after.experience),
    healing,
    damage,
    slain: slainSince(before.slain, after.slain),
  };
}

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
      const next = gainBetween(before, snapshot);
      if (
        next.experience > 0 ||
        next.healing > 0 ||
        next.damage.length > 0 ||
        next.slain.length > 0
      ) {
        setGain((previous) => ({
          ...next,
          revision: (previous?.revision ?? 0) + 1,
        }));
        if (next.experience > 0) {
          playSound(experienceSound(before.experience, snapshot.experience));
        }
      } else if (next.experience < 0 || snapshot.checkOffs < before.checkOffs) {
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
        className="pointer-events-none fixed inset-x-1.5 top-trail-feedback z-(--z-notification) flex justify-end sm:inset-x-(--header-gutter) lg:quest-panel-open:end-quest-feedback"
        role="status"
      >
        {gain !== undefined && (
          <FormStatus
            key={gain.revision}
            announce={false}
            icon="sparkle"
            layout="banner"
          >
            {gain.experience > 0 && (
              <span className="flex items-start gap-0.5 text-experience sm:gap-2">
                <Icon name="sparkle" size="banner" />
                {EXPERIENCE_COPY.worth(gain.experience)}
              </span>
            )}
            {gain.circle !== undefined && (
              <span className="text-experience">
                {EXPERIENCE_COPY.circleReached(
                  gain.circle,
                  titleOf(gain.circle),
                )}
              </span>
            )}
            {gain.healing > 0 && (
              <span className="flex items-start gap-0.5 text-heal sm:gap-2">
                <Icon name="heart" size="banner" />
                {EXPERIENCE_COPY.healthRestored(gain.healing)}
              </span>
            )}
            {gain.damage.map(({ monster, amount }) => (
              <span
                className="inline-flex items-center gap-1 text-health"
                key={monster.id}
              >
                <MonsterArt
                  layout="feedback"
                  label={monster.name}
                  monster={monster}
                />
                {EXPERIENCE_COPY.damageDealt(amount)}
              </span>
            ))}
            {gain.slain.map((monster) => (
              <span
                className="inline-flex items-center gap-1 text-experience"
                key={monster.id}
              >
                <MonsterArt layout="feedback" monster={monster} />
                {EXPERIENCE_COPY.slew(monster.name)}
              </span>
            ))}
          </FormStatus>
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
