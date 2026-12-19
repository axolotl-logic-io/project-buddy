import { Ornament } from "@/shared/presentation/ui/ornament.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Ornament",
  component: Ornament,
  tags: ["autodocs"],
  args: { kind: "emblem" },
});

export const Emblem = meta.story({ args: {} });

export const Divider = meta.story({ args: { kind: "divider" } });
