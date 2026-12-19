import { TextField } from "@/client/shared/ui/field.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Text Field",
  component: TextField,
  tags: ["autodocs"],
  args: {
    defaultValue: "Garden",
    label: "Grimoire name",
    name: "name",
  },
});

export const Default = meta.story({});

export const WithHint = meta.story({
  args: { hint: "Choose a name you will recognize in your workspace." },
});

export const WithError = meta.story({
  args: {
    defaultValue: "",
    error: "Enter a name for this grimoire.",
    required: true,
  },
});

export const Disabled = meta.story({
  args: { disabled: true },
});

export const LongContent = meta.story({
  args: {
    defaultValue:
      "A very long grimoire name that remains readable within a narrow phone viewport",
  },
});
