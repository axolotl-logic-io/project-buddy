/** @module-tag visual-pointer */
import { fn } from "storybook/test";
import { Button } from "@/client/shared/ui/button.tsx";
import { ConfirmDialog } from "@/client/shared/ui/confirm-dialog.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkConfirmColor } from "../../test/storybook/shared-ui/confirm-dialog.play.ts";
import { CONFIRM, DIALOG_ROLE, OPEN, TITLE } from "./confirm-dialog.fixture.ts";

const meta = preview.meta({
  title: "Shared UI/Confirm Dialog",
  component: ConfirmDialog,
  tags: ["autodocs"],
  args: {
    trigger: <Button variant="secondary">{OPEN}</Button>,
    title: TITLE,
    description: "The passage will be removed from this grimoire.",
    confirmLabel: CONFIRM,
    cancelLabel: "Cancel",
    onConfirm: fn(),
  },
});

export const Closed = meta.story({ args: { tone: "danger" } });

export const Primary = meta.story({
  globals: { theme: "ivory-vellum" },
  parameters: { a11y: { context: `[role=${DIALOG_ROLE}]` } },
  play: checkConfirmColor,
});

export const PrimaryInSootBrass = Primary.extend({
  globals: { theme: "soot-brass" },
});

export const PrimaryInEspressoLeather = Primary.extend({
  globals: { theme: "espresso-leather" },
});

export const DeletePassage = Primary.extend({ args: { tone: "danger" } });

export const DeletePassageInSootBrass = DeletePassage.extend({
  globals: { theme: "soot-brass" },
});

export const DeletePassageInEspressoLeather = DeletePassage.extend({
  globals: { theme: "espresso-leather" },
});
