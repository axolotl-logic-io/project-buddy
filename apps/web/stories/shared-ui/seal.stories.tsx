import { Seal } from "@/shared/presentation/ui/seal.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Seal",
  component: Seal,
  tags: ["autodocs"],
  args: { children: "A" },
});

export const Default = meta.story({ args: {} });

export const Compact = meta.story({ args: { compact: true } });
