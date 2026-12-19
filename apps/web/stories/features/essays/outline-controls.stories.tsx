import { OutlineTotals } from "@/client/features/essays/outline-controls.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Essays/Outline Totals",
  component: OutlineTotals,
  tags: ["autodocs"],
  args: { words: 350, paragraphs: 3, wordGoal: 1000 },
});

export const InProgress = meta.story({ args: {} });

export const WithoutGoal = meta.story({ args: { wordGoal: null } });

export const GoalReached = meta.story({ args: { words: 1050, paragraphs: 7 } });

export const Empty = meta.story({ args: { words: 0, paragraphs: 0 } });
