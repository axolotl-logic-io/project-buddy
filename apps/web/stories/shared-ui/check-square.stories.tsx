import { CheckSquare } from "@/shared/presentation/ui/check-square.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/CheckSquare",
  component: CheckSquare,
  tags: ["autodocs"],
  args: { mark: "unchecked" },
});

export const Unchecked = meta.story({ args: {} });

export const Checked = meta.story({ args: { mark: "checked" } });

export const Compact = meta.story({ args: { mark: "checked", compact: true } });
