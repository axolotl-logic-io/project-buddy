/** @module-tag visual-pointer */
/** @module-tag visual-pointer */
import { Dialog } from "@base-ui/react/dialog";
import type { ComponentProps, JSX } from "react";
import { DialogSurface } from "@/client/shared/ui/dialog-surface.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkLayout } from "../../test/storybook/shared-ui/dialog-surface.play.ts";
import { DIALOG_ROLE, TITLE } from "./dialog-surface.fixture.ts";

const meta = preview.meta({
  title: "Shared UI/Dialog Surface",
  component: DialogSurface,
  args: { title: TITLE, children: <p>Nothing to undo.</p> },
  parameters: { a11y: { context: `[role=${DIALOG_ROLE}]` } },
  render: (args: ComponentProps<typeof DialogSurface>): JSX.Element => (
    <Dialog.Root defaultOpen={true}>
      <Dialog.Portal>
        <DialogSurface {...args} />
      </Dialog.Portal>
    </Dialog.Root>
  ),
});

export const Default = meta.story({ play: checkLayout });

export const CustomSpacing = Default.extend({ args: { className: "gap-8" } });
