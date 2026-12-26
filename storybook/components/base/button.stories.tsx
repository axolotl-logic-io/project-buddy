import { fn } from "storybook/test";
import preview from "#.storybook/preview.tsx";
import { Button } from "@/client/base/button.tsx";

const meta = preview.meta({
  component: Button,
  args: { onClick: fn() },
});

export const Primary = meta.story({
  args: { children: "Save changes", variant: "primary" },
});

export const Secondary = meta.story({
  args: { children: "Save changes", variant: "secondary" },
});

export const Danger = meta.story({
  args: { children: "Delete grimoire", tone: "danger" },
});

export const SecondaryDanger = meta.story({
  args: { children: "Leave", tone: "danger", variant: "secondary" },
});

export const Small = meta.story({
  args: { children: "Edit", size: "sm", variant: "secondary" },
});

export const Busy = meta.story({
  args: { busy: true, children: "Saving", variant: "primary" },
});

export const Pressed = meta.story({
  args: { children: "Pinned", pressed: true, variant: "secondary" },
});

export const Disabled = meta.story({
  args: { children: "Save changes", disabled: true },
});

export const Icon = meta.story({
  args: {
    "aria-label": "Close dialog",
    children: undefined,
    icon: "close",
    label: "Close dialog",
    variant: "icon",
  },
});

export const Attached = meta.story({
  args: { attached: true, children: "Flee", variant: "secondary" },
});

export const Excerpt = meta.story({
  args: {
    children: "Surviving herbarium sheets preserve handwritten ink notes.",
    variant: "excerpt",
  },
});

export const Title = meta.story({
  args: { children: "Recurring tasks", variant: "title" },
});

export const PanelItem = meta.story({
  args: { children: "Send Feedback", variant: "panel-item" },
});
