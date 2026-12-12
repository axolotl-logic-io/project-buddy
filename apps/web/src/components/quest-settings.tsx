"use client";

import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type KeyboardEvent,
  useActionState,
  useCallback,
  useState,
} from "react";
import { Button, SettingsButton } from "@/components/ui/button.tsx";
import { DialogShade, DialogSurface } from "@/components/ui/dialog-surface.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { FormStatus } from "@/components/ui/form-message.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { QUEST_NAME_MAX_LENGTH } from "@/quests/quest-name.ts";
import { renameQuestAction } from "@/quests/rename-quest-action.ts";
import { QUEST_COPY } from "@/ui/copy/quests.ts";
import type { RenameState } from "@/ui/rename-state.ts";

const IDLE: RenameState = { kind: "idle" };

function preventDismiss(event: Event): void {
  event.preventDefault();
}

function NameEditor({
  questId,
  name,
  onClose,
}: {
  readonly questId: QuestId;
  readonly name: string;
  readonly onClose: (saved?: boolean) => void;
}): JSX.Element {
  const [draft, setDraft] = useState(name);
  const updateDraft = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setDraft(event.target.value);
    },
    [],
  );
  const save = useCallback(
    async (previous: RenameState, form: FormData): Promise<RenameState> => {
      const result = await withUpdateFeedback<RenameState>(
        () => renameQuestAction(previous, form),
        (message) => ({ kind: "invalid", message }),
      );
      if (result.kind === "saved") {
        onClose(true);
      }
      return result;
    },
    [onClose],
  );
  const [state, action, pending] = useActionState(save, IDLE);
  const focus = useCallback((input: HTMLInputElement | null): void => {
    input?.focus();
    input?.select();
  }, []);
  const cancel = useCallback((): void => {
    onClose();
  }, [onClose]);
  const cancelOnEscape = useCallback(
    (event: KeyboardEvent<HTMLElement>): void => {
      if (event.key === "Escape" && !pending) {
        event.preventDefault();
        onClose();
      }
    },
    [onClose, pending],
  );
  let error: string | undefined;
  if (state.kind === "invalid") {
    error = state.message;
  }
  return (
    <form
      action={action}
      className="flex min-w-0 flex-col gap-2"
      noValidate={true}
    >
      <input type="hidden" name="questId" value={questId} />
      <TextField
        label={QUEST_COPY.titleLabel}
        name="name"
        value={draft}
        onChange={updateDraft}
        maxLength={QUEST_NAME_MAX_LENGTH}
        error={error}
        onKeyDown={cancelOnEscape}
        readOnly={pending}
        ref={focus}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          aria-busy={pending}
          disabled={pending}
          onKeyDown={cancelOnEscape}
        >
          {QUEST_COPY.saveTitle}
        </Button>
        <Button
          variant="quiet"
          disabled={pending}
          onClick={cancel}
          onKeyDown={cancelOnEscape}
        >
          {QUEST_COPY.cancelTitle}
        </Button>
      </div>
    </form>
  );
}

function QuestSettings({
  questId,
  name,
}: {
  readonly questId: QuestId;
  readonly name: string;
}): JSX.Element {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const changeOpen = useCallback((open: boolean): void => {
    if (open) {
      setSaved(false);
    }
    setEditing(open);
  }, []);
  const close = useCallback((didSave = false): void => {
    setSaved(didSave);
    setEditing(false);
  }, []);
  return (
    <>
      <Dialog.Root open={editing} onOpenChange={changeOpen}>
        <Dialog.Trigger asChild={true}>
          <SettingsButton label={QUEST_COPY.settings} />
        </Dialog.Trigger>
        <Dialog.Portal>
          <DialogShade />
          <DialogSurface
            aria-describedby={undefined}
            onEscapeKeyDown={preventDismiss}
            onPointerDownOutside={preventDismiss}
          >
            <Dialog.Title asChild={true}>
              <Heading>{QUEST_COPY.settings}</Heading>
            </Dialog.Title>
            <NameEditor questId={questId} name={name} onClose={close} />
          </DialogSurface>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="sr-only">
        <FormStatus>{saved === true && QUEST_COPY.titleSaved}</FormStatus>
      </div>
    </>
  );
}

export { QuestSettings };
