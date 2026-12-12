"use client";

import {
  type JSX,
  type SubmitEvent,
  startTransition,
  useActionState,
  useCallback,
  useState,
  useTransition,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ConfirmDialog } from "@/components/ui/confirm-dialog.tsx";
import { SelectField, TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import { removeEssayAction } from "@/essays/essay-actions.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import type { QuestId } from "@/ids.ts";
import { ITEM_LIST_TYPE, LIST_WORD_MAX } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";

interface ImprintScrollSettings {
  readonly questId: QuestId;
  readonly list: List;
  // The quests the list can move to, its own among them.
  readonly quests: readonly MoveQuest[];
  // How many items the list holds, for the move's notice.
  readonly count: number;
}

type ListSettingsProps =
  | ImprintScrollSettings
  | { readonly essay: EssayAddress; readonly title: string };

function ListMoveSettings({
  questId,
  list,
  quests,
  count,
}: ImprintScrollSettings): JSX.Element | null {
  const [destination, setDestination] = useState<string>(questId);
  const source = quests.find(({ id }) => id === questId);
  if (source === undefined) {
    return null;
  }
  const target = quests.find(({ id }) => id === destination);
  return (
    <>
      <SelectField
        label={LISTS_COPY.fields.quest}
        name="destination"
        value={destination}
        onValueChange={setDestination}
        options={quests.map(({ id, name, active, sharing }) => ({
          value: id,
          label: QUEST_SHARING_COPY.option(name, sharing),
          disabled: !active && id !== questId,
        }))}
      />
      {target !== undefined && target.id !== source.id && (
        <Notice>
          {LISTS_COPY.listLeaves(list, source.name, target.name, count)}
        </Notice>
      )}
    </>
  );
}

function RemoveEssay({
  address,
}: {
  readonly address: EssayAddress;
}): JSX.Element {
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
    <>
      <ConfirmDialog
        trigger={
          <Button
            className="justify-self-start"
            variant="quiet"
            disabled={removing}
          >
            {ESSAY_COPY.removeEssay}
          </Button>
        }
        title={ESSAY_COPY.removeEssay}
        description={ESSAY_COPY.removeConfirm}
        confirmLabel={ESSAY_COPY.removeEssay}
        cancelLabel={ESSAY_COPY.cancel}
        variant="danger"
        onConfirm={remove}
      />
      {problem !== "" && <Alert>{problem}</Alert>}
    </>
  );
}

// The form mounts each time its dialog opens, so earlier errors and
// unsaved fields stay with the attempt that produced them.
function ListSettingsForm({
  settings,
  saved,
}: {
  readonly settings: ListSettingsProps;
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
  const [state, action, pending] = useActionState(save, {});
  const { name: nameDraft, type: typeDraft } = state.draft ?? {};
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
  const saveButton = (
    <Button type="submit" aria-busy={pending} disabled={pending}>
      {LISTS_COPY.save}
    </Button>
  );
  const alert = state.error !== undefined && <Alert>{state.error}</Alert>;
  const isEssay = "essay" in settings;
  let questId: QuestId;
  let listId: List["id"];
  let name: string;
  let nameLabel: string = LISTS_COPY.fields.name;
  let nameLimit: number | undefined;
  let className = "grid gap-4";
  let onSubmit: typeof submit | undefined;
  let options: JSX.Element;
  let footer: JSX.Element;
  if (isEssay) {
    ({ questId, essayId: listId } = settings.essay);
    name = settings.title;
    nameLabel = ESSAY_COPY.title;
    nameLimit = LIST_WORD_MAX;
    className += " sm:grid-cols-row-actions sm:items-end";
    options = <input type="hidden" name="type" value="essay" />;
    footer = (
      <>
        {saveButton}
        {alert}
      </>
    );
  } else {
    ({ questId } = settings);
    ({ id: listId, name } = settings.list);
    onSubmit = submit;
    options = (
      <>
        <SelectField
          label={LISTS_COPY.fields.type}
          name="type"
          defaultValue={typeDraft ?? settings.list.type}
          options={ITEM_LIST_TYPE.options.map((type) => ({
            value: type,
            label: LISTS_COPY.types[type],
          }))}
        />
        <ListMoveSettings {...settings} />
      </>
    );
    footer = (
      <>
        {alert}
        <div className="flex justify-end border-line/30 border-t pt-3">
          {saveButton}
        </div>
      </>
    );
  }
  const fields = (
    <form
      action={action}
      onSubmit={onSubmit}
      className={className}
      aria-label={LISTS_COPY.settings}
    >
      <input name="questId" type="hidden" value={questId} />
      <input name="listId" type="hidden" value={listId} />
      <TextField
        label={nameLabel}
        name="name"
        defaultValue={nameDraft ?? name}
        required={true}
        maxLength={nameLimit}
      />
      {options}
      {footer}
    </form>
  );
  if (isEssay) {
    return (
      <div className="grid gap-3">
        {fields}
        <RemoveEssay address={settings.essay} />
      </div>
    );
  }
  return fields;
}

// A Scroll's settings gear. Saving closes the dialog and returns focus
// to the gear.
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
  const isEssay = "essay" in props;
  let closeLabel: string = LISTS_COPY.closeSettings;
  if (isEssay) {
    closeLabel = ESSAY_COPY.close;
  }
  return (
    <>
      <FormDialog
        title={LISTS_COPY.settings}
        closeLabel={closeLabel}
        open={open}
        onOpenChange={changeOpen}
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
        <ListSettingsForm settings={props} saved={close} />
      </FormDialog>
      {!isEssay && (
        <div className="sr-only">
          <FormStatus>{saved === true && LISTS_COPY.saved}</FormStatus>
        </div>
      )}
    </>
  );
}

export { ListSettings };
