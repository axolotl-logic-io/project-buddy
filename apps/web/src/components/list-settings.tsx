"use client";

import {
  type ChangeEvent,
  type JSX,
  type SubmitEvent,
  startTransition,
  useActionState,
  useCallback,
  useState,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { SelectField, TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { ITEM_LIST_TYPE } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";

interface ListSettingsProps {
  readonly questId: QuestId;
  readonly list: List;
  // The quests the list can move to, its own among them.
  readonly quests: readonly MoveQuest[];
  // How many items the list holds, for the move's notice.
  readonly count: number;
}

// The dialog's form mounts each time the dialog opens, so it starts from
// the list's settings with no earlier error.
function ListSettingsForm({
  questId,
  list,
  quests,
  count,
  saved,
}: ListSettingsProps & { readonly saved: () => void }): JSX.Element {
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
  const [state, action, pending] = useActionState(save, {});
  const { name: nameDraft, type: typeDraft } = state.draft ?? {};
  const [destination, setDestination] = useState<string>(questId);
  const choose = useCallback((event: ChangeEvent<HTMLSelectElement>): void => {
    setDestination(event.currentTarget.value);
  }, []);
  // Once hydrated, the form isn't reset after a save, so a refused save
  // keeps the chosen quest and its notice in step.
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      startTransition(() => {
        action(form);
      });
    },
    [action],
  );
  const source = quests.find(({ id }) => id === questId);
  const target = quests.find(({ id }) => id === destination);
  return (
    <form
      action={action}
      onSubmit={submit}
      className="list-settings-form"
      aria-label={LISTS_COPY.settings}
    >
      <input name="questId" type="hidden" value={questId} />
      <input name="listId" type="hidden" value={list.id} />
      <TextField
        label={LISTS_COPY.fields.name}
        name="name"
        defaultValue={nameDraft ?? list.name}
        required={true}
      />
      <SelectField
        label={LISTS_COPY.fields.type}
        name="type"
        defaultValue={typeDraft ?? list.type}
      >
        {ITEM_LIST_TYPE.options.map((type) => (
          <option key={type} value={type}>
            {LISTS_COPY.types[type]}
          </option>
        ))}
      </SelectField>
      {source !== undefined && (
        <SelectField
          label={LISTS_COPY.fields.quest}
          name="destination"
          value={destination}
          onChange={choose}
        >
          {quests.map(({ id, name, active, sharing }) => (
            <option key={id} value={id} disabled={!active && id !== questId}>
              {QUEST_SHARING_COPY.option(name, sharing)}
            </option>
          ))}
        </SelectField>
      )}
      {source !== undefined &&
        target !== undefined &&
        target.id !== source.id && (
          <Notice>
            {LISTS_COPY.listLeaves(list, source.name, target.name, count)}
          </Notice>
        )}
      {state.error !== undefined && <Alert>{state.error}</Alert>}
      <div className="list-settings-foot">
        <Button type="submit" aria-busy={pending} disabled={pending}>
          {LISTS_COPY.save}
        </Button>
      </div>
    </form>
  );
}

// A list's gear and the dialog it opens with the list's settings: its
// name, type and quest. Saving closes the dialog, returns focus to the
// gear and says the list was saved.
function ListSettings(props: ListSettingsProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const changeOpen = useCallback((next: boolean): void => {
    if (next) {
      setSaved(false);
    }
    setOpen(next);
  }, []);
  const close = useCallback((): void => {
    setSaved(true);
    setOpen(false);
  }, []);
  return (
    <>
      <FormDialog
        title={LISTS_COPY.settings}
        closeLabel={LISTS_COPY.closeSettings}
        open={open}
        onOpenChange={changeOpen}
        trigger={
          <Button
            variant="quiet"
            className="list-page-settings-open"
            aria-label={LISTS_COPY.settings}
            title={LISTS_COPY.settings}
          >
            <Icon name="settings" />
          </Button>
        }
      >
        <ListSettingsForm {...props} saved={close} />
      </FormDialog>
      <div className="sr-only">
        <FormStatus>{saved === true && LISTS_COPY.saved}</FormStatus>
      </div>
    </>
  );
}

export { ListSettings };
