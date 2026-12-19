import { FolioDivider } from "@/shared/presentation/ui/folio-divider.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/FolioDivider",
  component: FolioDivider,
  tags: ["autodocs"],
  args: {},
});

export const Default = meta.story({ args: {} });
