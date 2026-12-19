import { SectionHead } from "@/shared/presentation/ui/section-head.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/SectionHead",
  component: SectionHead,
  tags: ["autodocs"],
  args: { id: "essay-total", title: "Essay total", detail: "350 words" },
});

export const Default = meta.story({ args: {} });
