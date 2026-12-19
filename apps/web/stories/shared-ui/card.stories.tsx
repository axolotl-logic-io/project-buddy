import { Card } from "@/shared/presentation/ui/card.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Card",
  component: Card,
  tags: ["autodocs"],
  args: {
    children: (
      <>
        <h2 className="font-heading font-semibold">Next task</h2>
        <p>Water the seedlings.</p>
      </>
    ),
  },
});

export const Section = meta.story({});

export const Group = meta.story({
  args: { as: "div" },
});
