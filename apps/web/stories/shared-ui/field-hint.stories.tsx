import { FieldHint } from "@/shared/presentation/ui/field-hint.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/FieldHint",
  component: FieldHint,
  tags: ["autodocs"],
  args: { children: "Choose a name for your grimoire." },
});

export const Default = meta.story({ args: {} });
