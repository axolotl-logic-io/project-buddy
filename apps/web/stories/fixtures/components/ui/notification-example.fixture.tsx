import { type JSX, useCallback } from "react";
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import { Button } from "@/client/shared/ui/button.tsx";
import { useNotification } from "@/client/shared/ui/use-notification.ts";

function NotificationExample({
  saveLabel,
  saved,
  undone,
  undoLabel,
  openLabel,
  closeLabel,
  copyLabel,
  copied,
  following,
}: {
  readonly saveLabel: string;
  readonly saved: string;
  readonly undone: string;
  readonly undoLabel: string;
  readonly openLabel: string;
  readonly closeLabel: string;
  readonly copyLabel: string;
  readonly copied: string;
  readonly following: string;
}): JSX.Element {
  const show = useNotification();

  const save = useCallback((): void => {
    show(saved, {
      action: {
        label: undoLabel,
        run: (): void => {
          show(undone);
        },
      },
    });
  }, [show, saved, undoLabel, undone]);
  const copy = useCallback((): void => {
    show(copied);
  }, [show, copied]);
  return (
    <main tabIndex={-1}>
      <Button onClick={save}>{saveLabel}</Button>
      <p>{following}</p>
      <FormDialog
        title={openLabel}
        closeLabel={closeLabel}
        trigger={<Button>{openLabel}</Button>}
      >
        <Button onClick={copy}>{copyLabel}</Button>
      </FormDialog>
    </main>
  );
}

export { NotificationExample };
