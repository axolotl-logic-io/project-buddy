import { HealthChange } from "@/shared/presentation/ui/health-change.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/HealthChange",
  component: HealthChange,
  tags: ["autodocs"],
  args: { kind: "damage", children: "−3 Health" },
});

export const Damage = meta.story({ args: {} });

export const Healing = meta.story({
  args: { kind: "healing", children: "+2 Health" },
});

export const Experience = meta.story({
  args: { kind: "experience", children: "+1 Experience" },
});
