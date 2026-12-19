import { SectionLabel } from "@/shared/presentation/ui/section-label.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/SectionLabel",
  component: SectionLabel,
  tags: ["autodocs"],
  args: { children: "Pinned passages" },
});

export const Default = meta.story({ args: {} });

export const Heading = meta.story({ args: { as: "h2" } });
