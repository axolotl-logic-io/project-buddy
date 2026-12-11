"use client";

import { Dialog } from "radix-ui";
import type { ComponentProps, JSX } from "react";
import { Button } from "@/components/ui/button.tsx";

// The form and actions shared by the Home and list item dialogs.
function ListItemForm({
  cancelLabel,
  submitLabel,
  saving,
  blocked = saving,
  children,
  ...form
}: Pick<ComponentProps<"form">, "onSubmit" | "noValidate" | "children"> & {
  readonly cancelLabel: string;
  readonly submitLabel: string;
  readonly saving: boolean;
  readonly blocked?: boolean;
}): JSX.Element {
  return (
    <form
      {...form}
      className="grid min-w-0 gap-3 [&>.cadence-button[data-recurring=false]]:bg-field [&>.cadence-button]:justify-self-start [&>.cadence-button]:font-normal"
    >
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <Dialog.Close asChild={true}>
          <Button disabled={saving} variant="secondary">
            {cancelLabel}
          </Button>
        </Dialog.Close>
        <Button aria-busy={blocked} disabled={blocked} type="submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export { ListItemForm };
