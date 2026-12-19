import { fn } from "storybook/test";
import { TallyAmountForm } from "@/client/features/tallies/tally-amount-form.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Tallies/Tally Amount Form",
  component: TallyAmountForm,
  tags: ["autodocs"],
  args: {
    label: "Amount",
    submit: "Add",
    disabled: false,
    onSave: fn(),
    onClose: fn(),
  },
});

export const AddAmount = meta.story({ args: {} });

export const EditTotal = meta.story({
  args: { initial: "12", label: "Day total", submit: "Save" },
});

export const Disabled = meta.story({ args: { initial: "12", disabled: true } });
