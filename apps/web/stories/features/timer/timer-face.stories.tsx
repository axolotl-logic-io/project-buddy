import { TimerFace } from "@/client/features/timer/timer-face.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Timer/Timer Face",
  component: TimerFace,
  tags: ["autodocs"],
  args: {
    phase: {
      kind: "work",
      startMs: 0,
      remainingMs: 720_000,
      elapsedFraction: 0.52,
    },
    upcoming: 5,
    words: 180,
  },
});

export const Work = meta.story({ args: {} });

export const Break = meta.story({
  args: {
    phase: {
      kind: "break",
      startMs: 1_500_000,
      remainingMs: 180_000,
      elapsedFraction: 0.4,
    },
    upcoming: 25,
  },
});

export const WithoutSprintWords = meta.story({ args: { words: undefined } });
