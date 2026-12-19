import { ProgressBar } from "@/shared/presentation/ui/progress-bar.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/ProgressBar",
  component: ProgressBar,
  tags: ["autodocs"],
  args: { "aria-label": "Essay word goal", max: 1000, value: 350 },
});

export const WordGoal = meta.story({ args: {} });

export const Experience = meta.story({
  args: { "aria-label": "Experience", max: 100, value: 70, tone: "experience" },
});
