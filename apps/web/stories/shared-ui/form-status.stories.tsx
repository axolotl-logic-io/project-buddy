/** @module-tag feedback-recovery */
/** @module-tag feedback-recovery */
import { type JSX, useCallback, useState } from "react";
import { fn } from "storybook/test";
import { Button } from "@/client/shared/ui/button.tsx";
import { FormStatus } from "@/shared/presentation/ui/form-message.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkAfterSaving } from "../../test/storybook/shared-ui/form-status.play.ts";
import { SAVED } from "./form-status.fixture.ts";

function SaveExample(): JSX.Element {
  const [message, setMessage] = useState("");
  const save = useCallback((): void => {
    setMessage(SAVED);
  }, []);
  return (
    <div className="flex flex-col items-start gap-3">
      <Button onClick={save}>Save changes</Button>
      <FormStatus>{message}</FormStatus>
    </div>
  );
}

const meta = preview.meta({
  title: "Shared UI/Form Status",
  component: FormStatus,
  tags: ["autodocs"],
  args: { children: SAVED },
});

export const Saved = meta.story({});

export const ErrorStatus = meta.story({
  args: { children: "Your changes could not be saved.", error: true },
});

export const WithActions = meta.story({
  args: {
    actions: (
      <>
        <Button onClick={fn()} variant="secondary">
          Undo
        </Button>
        <Button
          aria-label="Dismiss"
          icon="close"
          label="Dismiss"
          variant="icon"
        />
      </>
    ),
    layout: "notification",
  },
});

export const LongMessage = meta.story({
  args: {
    children:
      "Your changes were saved and your workspace summary will refresh in a moment.",
  },
});

export const Empty = meta.story({
  args: { children: undefined },
});

export const AfterSaving = meta.story({
  render: SaveExample,
  play: checkAfterSaving,
});
