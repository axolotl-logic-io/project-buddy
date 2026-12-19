/** @module-tag visual-pointer */
import { Alert } from "@/shared/presentation/ui/form-message.tsx";
import preview from "../../.storybook/preview.tsx";
import {
  checkBoxed,
  checkInlineBorder,
} from "../../test/storybook/shared-ui/alert.play.ts";

const meta = preview.meta({
  title: "Shared UI/Alert",
  component: Alert,
  tags: ["autodocs"],
  args: { children: "The grimoire could not be saved. Try again." },
});

const FIELD_ERROR_ID = "title-error";

export const Boxed = meta.story({
  args: { id: FIELD_ERROR_ID },
  play: checkBoxed,
});

export const Inline = meta.story({
  args: { variant: "inline" },
  play: checkInlineBorder,
});

export const InlineWithId = Inline.extend({
  args: { id: FIELD_ERROR_ID },
});

export const LongMessage = meta.story({
  args: {
    children:
      "The grimoire could not be saved because the connection timed out while syncing your latest edits. Wait a moment and try again.",
  },
});
