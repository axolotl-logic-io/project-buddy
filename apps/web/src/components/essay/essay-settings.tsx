"use client";

import {
  type JSX,
  useActionState,
  useCallback,
  useState,
  useTransition,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ConfirmDialog } from "@/components/ui/confirm-dialog.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import { removeEssayAction } from "@/essays/essay-actions.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

// The dialog's body mounts each time it opens, so it starts from the
// essay's title with no earlier error.
function EssaySettingsForm({
  address,
  title,
  saved,
}: {
  readonly address: EssayAddress;
  readonly title: string;
  readonly saved: () => void;
}): JSX.Element {
  const save = useCallback(
    async (
      previous: Awaited<ReturnType<typeof saveListAction>>,
      form: FormData,
    ): ReturnType<typeof saveListAction> => {
      const next = await withUpdateFeedback(
        () => saveListAction(previous, form),
        (error) => ({
          draft: {
            name: String(form.get("name") ?? ""),
            type: String(form.get("type") ?? ""),
          },
          error,
        }),
      );
      if (next.saved === true) {
        saved();
      }
      return next;
    },
    [saved],
  );
  const [state, action, saving] = useActionState(save, {});
  const { name } = state.draft ?? {};
  const [problem, setProblem] = useState("");
  const [removing, startRemoving] = useTransition();
  const remove = useCallback((): void => {
    startRemoving(async () => {
      setProblem(
        await withUpdateFeedback(
          () => removeEssayAction(address),
          (message) => message,
        ),
      );
    });
  }, [address]);
  return (
    <div className="grid gap-3">
      <form
        action={action}
        className="grid gap-4 sm:grid-cols-row-actions sm:items-end"
        aria-label={LISTS_COPY.settings}
      >
        <input type="hidden" name="questId" value={address.questId} />
        <input type="hidden" name="listId" value={address.essayId} />
        <input type="hidden" name="type" value="essay" />
        <TextField
          label={COPY.title}
          name="name"
          defaultValue={name ?? title}
          required={true}
          maxLength={80}
        />
        <Button type="submit" disabled={saving}>
          {LISTS_COPY.save}
        </Button>
        {state.error !== undefined && <Alert>{state.error}</Alert>}
      </form>
      <ConfirmDialog
        trigger={
          <Button
            className="justify-self-start"
            variant="quiet"
            disabled={removing}
          >
            {COPY.removeEssay}
          </Button>
        }
        title={COPY.removeEssay}
        description={COPY.removeConfirm}
        confirmLabel={COPY.removeEssay}
        cancelLabel={COPY.cancel}
        variant="danger"
        onConfirm={remove}
      />
      {problem !== "" && <Alert>{problem}</Alert>}
    </div>
  );
}

// The gear and the dialog it opens. Saving the title closes the dialog
// and returns focus to the gear.
function EssaySettings({
  address,
  title,
}: {
  readonly address: EssayAddress;
  readonly title: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const saved = useCallback((): void => {
    setOpen(false);
  }, []);
  return (
    <FormDialog
      title={LISTS_COPY.settings}
      closeLabel={COPY.close}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          variant="quiet"
          className="shrink-0 px-0 aria-expanded:bg-field aria-expanded:text-primary"
          aria-label={LISTS_COPY.settings}
          title={LISTS_COPY.settings}
        >
          <Icon name="settings" />
        </Button>
      }
    >
      <EssaySettingsForm address={address} title={title} saved={saved} />
    </FormDialog>
  );
}

export { EssaySettings };
