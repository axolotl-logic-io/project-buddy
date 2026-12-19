import { BackLink } from "@/shared/presentation/ui/back-link.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/BackLink",
  component: BackLink,
  tags: ["autodocs"],
  args: { href: "#library", children: "Back to Library" },
});

export const Default = meta.story({ args: {} });
