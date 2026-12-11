"use client";

import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type KeyboardEvent,
  useActionState,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { DialogShade, DialogSurface } from "@/components/ui/dialog-surface.tsx";
import { TextInput } from "@/components/ui/field-control.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import { LIST_WORD_MAX } from "@/lists/list.ts";
import { renameListAction } from "@/lists/rename-list-action.ts";
import { QUEST_NAME_MAX_LENGTH } from "@/quests/quest-name.ts";
import { renameQuestAction } from "@/quests/rename-quest-action.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_COPY } from "@/ui/copy/quests.ts";
import type { RenameState, RenameSubject } from "@/ui/rename-state.ts";

const IDLE: RenameState = { kind: "idle" };

interface Renaming {
  readonly action: (
    previous: RenameState,
    form: FormData,
  ) => Promise<RenameState>;
  // The hidden fields that name what the form renames.
  readonly fields: Readonly<Record<string, string>>;
  readonly maxLength: number;
  readonly copy: {
    readonly open: string;
    readonly label: string;
    readonly save: string;
    readonly cancel: string;
    readonly saved: string;
  };
}

function renamingOf(subject: RenameSubject): Renaming {
  if (subject.kind === "list") {
    return {
      action: renameListAction,
      fields: { questId: subject.questId, listId: subject.id },
      maxLength: LIST_WORD_MAX,
      copy: LISTS_COPY.rename,
    };
  }
  return {
    action: renameQuestAction,
    fields: { questId: subject.id },
    maxLength: QUEST_NAME_MAX_LENGTH,
    copy: {
      open: QUEST_COPY.rename,
      label: QUEST_COPY.titleLabel,
      save: QUEST_COPY.saveTitle,
      cancel: QUEST_COPY.cancelTitle,
      saved: QUEST_COPY.titleSaved,
    },
  };
}

function preventDismiss(event: Event): void {
  event.preventDefault();
}

function NameEditor({
  renaming: { action: rename, fields, maxLength, copy },
  name,
  onClose,
}: {
  readonly renaming: Renaming;
  readonly name: string;
  readonly onClose: (name?: string) => void;
}): JSX.Element {
  const errorId = useId();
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
        () => rename(previous, form),
        (message) => ({ kind: "invalid", message }),
      );
      if (result.kind === "saved") {
        onClose(result.name);
      }
      return result;
    },
    [rename, onClose],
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
  return (
    <form
      action={action}
      className="flex min-w-0 flex-col gap-2"
      noValidate={true}
    >
      {Object.entries(fields).map(([field, value]) => (
        <input key={field} type="hidden" name={field} value={value} />
      ))}
      <TextInput
        className="min-h-(--target-size) w-full min-w-0 font-heading text-section-heading sm:text-page-heading"
        name="name"
        value={draft}
        onChange={updateDraft}
        maxLength={maxLength}
        aria-label={copy.label}
        aria-describedby={errorId}
        aria-invalid={state.kind === "invalid"}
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
          {copy.save}
        </Button>
        <Button
          variant="quiet"
          disabled={pending}
          onClick={cancel}
          onKeyDown={cancelOnEscape}
        >
          {copy.cancel}
        </Button>
      </div>
      {state.kind === "invalid" && <Alert id={errorId}>{state.message}</Alert>}
    </form>
  );
}

// A pencil beside a quest's or a list's name in the trail band. Editing
// happens in a dialog so the navigation stays compact; saving returns focus
// to the pencil.
function TrailRename({
  subject,
}: {
  readonly subject: RenameSubject;
}): JSX.Element {
  const renaming = renamingOf(subject);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<string | undefined>(undefined);
  const renameRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);
  useEffect(() => {
    if (editing === false && restoreFocusRef.current === true) {
      renameRef.current?.focus();
      restoreFocusRef.current = false;
    }
  }, [editing]);
  const open = useCallback((): void => {
    setSaved(undefined);
    setEditing(true);
  }, []);
  const close = useCallback((name?: string): void => {
    setSaved(name);
    restoreFocusRef.current = true;
    setEditing(false);
  }, []);
  let shown = subject.name;
  if (saved !== undefined) {
    shown = saved;
  }
  return (
    <div className="trail-rename in-[.trail-band]:shrink-0 in-[.trail-band]:self-center">
      <Dialog.Root open={editing} onOpenChange={setEditing}>
        <Dialog.Trigger asChild={true}>
          <Button
            ref={renameRef}
            variant="quiet"
            className="in-[.trail-band]:my-trail-rename shrink-0 justify-center"
            aria-label={renaming.copy.open}
            title={renaming.copy.open}
            onClick={open}
          >
            <Icon name="pencil" />
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <DialogShade />
          <DialogSurface
            aria-describedby={undefined}
            onEscapeKeyDown={preventDismiss}
            onPointerDownOutside={preventDismiss}
          >
            <Dialog.Title asChild={true}>
              <Heading>{renaming.copy.label}</Heading>
            </Dialog.Title>
            <NameEditor renaming={renaming} name={shown} onClose={close} />
          </DialogSurface>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="sr-only">
        <FormStatus>{saved !== undefined && renaming.copy.saved}</FormStatus>
      </div>
    </div>
  );
}

export { TrailRename };
