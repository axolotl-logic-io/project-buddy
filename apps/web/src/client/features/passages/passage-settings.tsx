"use client";

import {
  type ChangeEvent,
  type JSX,
  type ReactNode,
  type RefObject,
  useCallback,
  useRef,
  useState,
  useTransition,
} from "react";
import { removeEssayAction } from "@/actions/essays/essay-actions.ts";
import { savePassageAction } from "@/actions/passages/passage-actions.ts";
import {
  discardZoteroChangesAction,
  removeZoteroPassageAction,
  saveZoteroPassageSettingsAction,
} from "@/actions/zotero/zotero-actions.ts";
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import { grimoireOption } from "@/client/shared/passage-destination.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import { ConfirmDialog } from "@/client/shared/ui/confirm-dialog.tsx";
import {
  DialogActions,
  DialogCancel,
} from "@/client/shared/ui/dialog-actions.tsx";
import { SelectField, TextField } from "@/client/shared/ui/field.tsx";
import { useNotification } from "@/client/shared/ui/use-notification.ts";
import { useFormAction } from "@/client/shared/use-form-action.ts";
import { CheckableFields } from "@/client/shared/zotero/checkable-fields.tsx";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { MoveGrimoire } from "@/shared/contracts/passages/move-choices.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { ZoteroPassage } from "@/shared/contracts/zotero/zotero-passage.ts";
import {
  ESSAY_WORD_GOAL,
  MAX_ESSAY_WORD_GOAL,
  paragraphGoal,
} from "@/shared/domain/essays/essay-goal.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import {
  PASSAGE_WORD_MAX,
  SPELL_PASSAGE_KIND,
} from "@/shared/domain/passages/passage.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import { FieldHint } from "@/shared/presentation/ui/field-hint.tsx";
import { Alert, Notice } from "@/shared/presentation/ui/form-message.tsx";

const ZOTERO: typeof ZOTERO_COPY.settings = ZOTERO_COPY.settings;

interface ZoteroSettings {
  readonly questId: GrimoireId;
  readonly zotero: ZoteroPassage;
}

type Settings =
  | SpellPassageSettings
  | {
      readonly essay: EssayAddress;
      readonly title: string;
      readonly wordGoal: number | null;
    }
  | ZoteroSettings;

interface FormState {
  readonly draft?: Partial<Record<string, string>>;
  readonly error?: string;
  readonly saved?: boolean | string;
}
interface SpellPassageSettings {
  readonly questId: GrimoireId;
  readonly list: Passage;
  // The quests the list can move to, its own among them.
  readonly quests: readonly MoveGrimoire[];
  // How many items the list holds, for the move's notice.
  readonly count: number;
}

function PassageMoveSettings({
  questId,
  list,
  quests,
  count,
}: SpellPassageSettings): JSX.Element | null {
  const [chosenGrimoire, setChosenGrimoire] = useState<string | undefined>(
    undefined,
  );
  const destination = chosenGrimoire ?? questId;
  const source = quests.find(({ id }) => id === questId);
  if (source === undefined) {
    return null;
  }
  const target = quests.find(({ id }) => id === destination);
  return (
    <>
      <SelectField
        label={PASSAGES_COPY.fields.quest}
        name="destination"
        value={destination}
        onValueChange={setChosenGrimoire}
        options={quests.map((quest) =>
          grimoireOption(quest, !quest.active && quest.id !== questId),
        )}
      />
      {target !== undefined && target.id !== source.id && (
        <Notice>
          {PASSAGES_COPY.passageLeaves(list, source.name, target.name, count)}
        </Notice>
      )}
    </>
  );
}

function SettingsConfirmation({
  label,
  copy,
  confirm,
  busy,
  danger = false,
}: {
  readonly label: string;
  readonly copy: {
    readonly title: string;
    readonly description: string;
    readonly confirm: string;
    readonly cancel: string;
  };
  readonly confirm: () => void;
  readonly busy: boolean;
  readonly danger?: boolean;
}): JSX.Element {
  let tone: "danger" | undefined;
  if (danger === true) {
    tone = "danger";
  }
  return (
    <ConfirmDialog
      trigger={
        <Button className="justify-self-start" variant="link" disabled={busy}>
          {label}
        </Button>
      }
      title={copy.title}
      description={copy.description}
      confirmLabel={copy.confirm}
      cancelLabel={copy.cancel}
      tone={tone}
      onConfirm={confirm}
    />
  );
}

function RemoveSettings({
  settings,
}: {
  readonly settings: Settings;
}): JSX.Element | null {
  const [working, startWork] = useTransition();
  const notify = useNotification();
  const change = useCallback(
    (discardWaiting: boolean): void => {
      notify(undefined);
      startWork(async () => {
        if ("essay" in settings) {
          notify(await removeEssayAction(settings.essay), { error: true });
          return;
        }
        if ("zotero" in settings) {
          const {
            questId,
            zotero: { list },
          } = settings;
          let action = removeZoteroPassageAction;
          if (discardWaiting) {
            action = discardZoteroChangesAction;
          }
          const result = await action(questId, list.id);
          notify(result.message, { error: !result.ok });
        }
      });
    },
    [notify, settings],
  );
  const discard = useCallback((): void => {
    change(true);
  }, [change]);
  const remove = useCallback((): void => {
    change(false);
  }, [change]);

  let destructive: ReactNode;
  if ("essay" in settings) {
    destructive = (
      <SettingsConfirmation
        label={ESSAY_COPY.removeEssay}
        copy={{
          title: ESSAY_COPY.removeEssay,
          description: ESSAY_COPY.removeConfirm,
          confirm: ESSAY_COPY.removeEssay,
          cancel: ESSAY_COPY.cancel,
        }}
        confirm={remove}
        busy={working}
        danger={true}
      />
    );
  } else if ("zotero" in settings) {
    const { zotero } = settings;
    destructive = (
      <>
        {zotero.pending > 0 && (
          <SettingsConfirmation
            label={ZOTERO.discard}
            copy={ZOTERO.discardConfirm}
            confirm={discard}
            busy={working}
          />
        )}
        <SettingsConfirmation
          label={ZOTERO.remove}
          copy={ZOTERO.removeConfirm}
          confirm={remove}
          busy={working}
          danger={true}
        />
      </>
    );
  } else {
    return null;
  }
  return <div className="flex flex-wrap items-center gap-3">{destructive}</div>;
}

function EssayWordGoalField({
  goalRef,
  initialValue,
}: {
  readonly goalRef: RefObject<HTMLInputElement | null>;
  readonly initialValue: string;
}): JSX.Element {
  const [value, setValue] = useState(initialValue);
  const change = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setValue(event.currentTarget.value);
  }, []);
  const { data: wordGoal } = ESSAY_WORD_GOAL.safeParse(value);
  let preview = "";
  if (wordGoal !== undefined && wordGoal !== null) {
    preview = ESSAY_COPY.paragraphGoalPreview(paragraphGoal(wordGoal));
  }
  return (
    <div className="grid gap-1">
      <TextField
        ref={goalRef}
        label={ESSAY_COPY.wordGoal}
        hint={ESSAY_COPY.wordGoalHint}
        name="wordGoal"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_ESSAY_WORD_GOAL}
        step={1}
        value={value}
        onChange={change}
      />
      <FieldHint className="min-h-5" aria-live="polite">
        {preview}
      </FieldHint>
    </div>
  );
}

function SettingsForm({
  settings,
  goalRef,
  onSaved,
}: {
  readonly settings: Settings;
  readonly goalRef: RefObject<HTMLInputElement | null>;
  readonly onSaved: () => void;
}): JSX.Element {
  const isEssay = "essay" in settings;
  const isZotero = "zotero" in settings;
  let action:
    | typeof savePassageAction
    | typeof saveZoteroPassageSettingsAction = savePassageAction;
  if (isZotero) {
    action = saveZoteroPassageSettingsAction;
  }
  const save = useCallback(
    async (_previous: FormState, form: FormData): Promise<FormState> => {
      const result = await action({}, form);
      if (result.saved === true || typeof result.saved === "string") {
        onSaved();
      }
      return result;
    },
    [action, onSaved],
  );
  const { state, nativeAction, submit, pending } = useFormAction(save, {});
  const {
    name: draftName,
    type: draftType,
    checkable: draftCheckable,
    tag: draftTag,
    wordGoal: draftWordGoal,
  } = state.draft ?? {};
  const [checkable, setCheckable] = useState(
    draftCheckable === "on" ||
      (isZotero && settings.zotero.checkmarkTag !== undefined),
  );
  let questId: GrimoireId;
  let listId: Passage["id"];
  let name: string;
  let nameLabel: string = PASSAGES_COPY.fields.name;
  let nameHint: string | undefined;
  let nameLimit: number | undefined;
  let fields: ReactNode;
  if (isEssay) {
    ({ questId, essayId: listId } = settings.essay);
    name = settings.title;
    nameLabel = ESSAY_COPY.title;
    nameLimit = PASSAGE_WORD_MAX;
    let initialGoal = "";
    if (settings.wordGoal !== null) {
      initialGoal = String(settings.wordGoal);
    }
    fields = (
      <>
        <input type="hidden" name="type" value="essay" />
        <EssayWordGoalField
          goalRef={goalRef}
          initialValue={draftWordGoal ?? initialGoal}
        />
      </>
    );
  } else if (isZotero) {
    ({ questId } = settings);
    const { zotero } = settings;
    ({ id: listId, name } = zotero.list);
    ({ name: nameLabel, nameHint } = ZOTERO);
    nameLimit = PASSAGE_WORD_MAX;
    fields = (
      <>
        <FieldHint>{ZOTERO.collection(zotero.collectionName)}</FieldHint>
        <CheckableFields
          checkable={checkable}
          tag={draftTag ?? zotero.checkmarkTag}
          onCheckable={setCheckable}
        />
      </>
    );
  } else {
    ({ questId } = settings);
    ({ id: listId, name } = settings.list);
    fields = (
      <>
        <SelectField
          label={PASSAGES_COPY.fields.kind}
          name="type"
          defaultValue={draftType ?? settings.list.type}
          options={SPELL_PASSAGE_KIND.options.map((type) => ({
            value: type,
            label: PASSAGES_COPY.kinds[type],
          }))}
        />
        <PassageMoveSettings {...settings} />
      </>
    );
  }
  const { error } = state;
  return (
    <div className="flex flex-col gap-3">
      <form
        action={nativeAction}
        onSubmit={submit}
        className="grid gap-3"
        aria-label={PASSAGES_COPY.settings}
      >
        <input name="questId" type="hidden" value={questId} />
        <input name="listId" type="hidden" value={listId} />
        <TextField
          label={nameLabel}
          hint={nameHint}
          name="name"
          defaultValue={draftName ?? name}
          required={true}
          maxLength={nameLimit}
        />
        {fields}
        {error !== undefined && <Alert>{error}</Alert>}
        <DialogActions>
          {isEssay === true && (
            <DialogCancel disabled={pending}>{ESSAY_COPY.cancel}</DialogCancel>
          )}
          <Button type="submit" busy={pending} disabled={pending}>
            {PASSAGES_COPY.save}
          </Button>
        </DialogActions>
      </form>
      <RemoveSettings settings={settings} />
    </div>
  );
}

function PassageSettings(settings: Settings): JSX.Element {
  const [open, setOpen] = useState(false);
  const goalRef = useRef<HTMLInputElement>(null);
  const focusGoal = useCallback((): boolean => {
    const goal = goalRef.current;
    if (goal !== null) {
      goal.focus();
      return false;
    }
    return true;
  }, []);
  const notify = useNotification();
  const close = useCallback((): void => {
    notify(PASSAGES_COPY.saved);
    setOpen(false);
  }, [notify]);
  const isEssay = "essay" in settings;
  let closeLabel: string = PASSAGES_COPY.closeSettings;
  if (isEssay) {
    closeLabel = ESSAY_COPY.close;
  }
  return (
    <FormDialog
      title={PASSAGES_COPY.settings}
      closeLabel={closeLabel}
      open={open}
      onOpenChange={setOpen}
      onOpenAutoFocus={focusGoal}
      trigger={
        <Button variant="icon" icon="settings" label={PASSAGES_COPY.settings} />
      }
    >
      <SettingsForm settings={settings} goalRef={goalRef} onSaved={close} />
    </FormDialog>
  );
}

export { PassageSettings };
