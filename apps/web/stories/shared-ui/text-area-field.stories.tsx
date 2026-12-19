import { TextAreaField } from "@/client/shared/ui/field.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Text Area Field",
  component: TextAreaField,
  tags: ["autodocs"],
  args: {
    defaultValue: "Plant the first row of seeds.",
    label: "Notes",
    name: "notes",
    rows: 5,
  },
});

export const Default = meta.story({
  args: { hint: "Record details you want to revisit later." },
});

export const WithError = meta.story({
  args: {
    defaultValue: "",
    error: "Enter notes before saving.",
    required: true,
  },
});
