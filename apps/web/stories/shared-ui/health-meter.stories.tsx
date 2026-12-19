import { HealthMeter } from "@/shared/presentation/ui/health-meter.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/HealthMeter",
  component: HealthMeter,
  tags: ["autodocs"],
  args: { "aria-label": "Health", min: 0, max: 10, value: 6 },
});

export const Default = meta.story({ args: {} });

export const Tarot = meta.story({ args: { variant: "tarot" } });

export const Depleted = meta.story({ args: { value: 0 } });
