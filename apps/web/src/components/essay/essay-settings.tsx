"use client";

import {
  type JSX,
  useActionState,
  useCallback,
  useState,
  useTransition,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { ConfirmDialog } from "@/components/ui/confirm-dialog.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { removeEssayAction } from "@/essays/essay-actions.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

function EssaySettings({
  address,
  title,
}: {
  readonly address: EssayAddress;
  readonly title: string;
}): JSX.Element {
  const [state, action, saving] = useActionState(saveListAction, {});
  const { name } = state.draft ?? {};
  const [problem, setProblem] = useState("");
  const [removing, startRemoving] = useTransition();
  const remove = useCallback((): void => {
    startRemoving(async () => {
      setProblem(await removeEssayAction(address));
    });
  }, [address]);
  return (
    <div className="essay-settings">
      <form
        action={action}
        className="list-settings-form"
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
        <FormStatus>{state.saved === true && LISTS_COPY.saved}</FormStatus>
      </form>
      <ConfirmDialog
        trigger={
          <Button variant="quiet" disabled={removing}>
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

export { EssaySettings };
