import { FightBlockers } from "@/client/features/fights/fight-blockers.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Fights/Fight Blockers",
  component: FightBlockers,
  tags: ["autodocs"],
  args: {
    blockers: [
      { text: "Recover Health before starting a fight.", action: undefined },
    ],
  },
});

export const Health = meta.story({ args: {} });

export const WithAction = meta.story({
  args: {
    blockers: [
      {
        text: "Finish your tasks before starting a fight.",
        action: { href: "/", label: "Go to Home" },
      },
    ],
  },
});
