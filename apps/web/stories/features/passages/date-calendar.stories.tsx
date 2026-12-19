import { fn } from "storybook/test";
import { DateCalendar } from "@/client/features/passages/date-calendar.tsx";
import preview from "../../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Features/Passages/Date Calendar",
  component: DateCalendar,
  tags: ["autodocs"],
  args: {
    label: "Choose a date",
    chosen: "2026-12-19",
    today: "2026-12-19",
    onChoose: fn(),
  },
});

export const Today = meta.story({ args: {} });

export const AnotherMonth = meta.story({ args: { chosen: "2027-01-10" } });
