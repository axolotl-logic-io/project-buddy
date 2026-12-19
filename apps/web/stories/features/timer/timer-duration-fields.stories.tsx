import { TimerDurationFields } from "@/client/features/timer/timer-duration-fields.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Timer/Duration Fields",
  component: TimerDurationFields,
  tags: ["autodocs"],
  args: {
    work: {
      label: "Work",
      defaultValue: 25,
      options: [
        { value: 15, label: "15 minutes" },
        { value: 25, label: "25 minutes" },
        { value: 50, label: "50 minutes" },
      ],
    },
    rest: {
      label: "Break",
      defaultValue: 5,
      options: [
        { value: 5, label: "5 minutes" },
        { value: 10, label: "10 minutes" },
        { value: 15, label: "15 minutes" },
      ],
    },
  },
});

export const Default = meta.story({});
