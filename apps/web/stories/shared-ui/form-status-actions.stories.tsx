/** @module-tag discoverability */
import { fn } from "storybook/test";
import { Button } from "@/client/shared/ui/button.tsx";
import { FormStatus } from "@/shared/presentation/ui/form-message.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkWithoutMessage } from "../../test/storybook/shared-ui/form-status-actions.play.ts";

const meta = preview.meta({
  title: "Shared UI/Form Status Actions",
  component: FormStatus,
  args: {
    actions: (
      <Button onClick={fn()} variant="secondary">
        Undo
      </Button>
    ),
  },
});

export const WithoutMessage = meta.story({
  play: checkWithoutMessage,
});
