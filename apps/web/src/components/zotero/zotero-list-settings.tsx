"use client";

import {
  type ChangeEvent,
  type JSX,
  useCallback,
  useState,
  useTransition,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { ConfirmDialog } from "@/components/ui/confirm-dialog.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import {
  discardZoteroChangesAction,
  removeZoteroListAction,
  saveZoteroListSettingsAction,
} from "@/zotero/zotero-actions.ts";
import type { ZoteroList } from "@/zotero/zotero-list-store.ts";

const COPY: typeof ZOTERO_COPY.settings = ZOTERO_COPY.settings;

// The checkbox that makes a list checkable, and the tag field it shows.
function CheckableFields({
  checkable,
  tag,
  onCheckable,
  offHint = ZOTERO_COPY.setup.checkableHint,
}: {
  readonly checkable: boolean;
  readonly tag: string | undefined;
  readonly onCheckable: (checkable: boolean) => void;
  // The hint while the list isn't checkable.
  readonly offHint?: string;
}): JSX.Element {
  let hint = offHint;
  if (checkable) {
    hint = ZOTERO_COPY.setup.checkableHint;
  }
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      onCheckable(event.target.checked);
    },
    [onCheckable],
  );
  return (
    <fieldset className="flex flex-col gap-1 border-0 p-0">
      <label className="flex min-h-(--target-size) items-center gap-2">
        <input
          type="checkbox"
          name="checkable"
          checked={checkable}
          onChange={change}
        />
        <span>{ZOTERO_COPY.setup.checkable}</span>
      </label>
      <FieldHint>{hint}</FieldHint>
      {checkable === true && (
        <TextField
          label={ZOTERO_COPY.setup.tag}
          hint={ZOTERO_COPY.setup.tagHint}
          name="tag"
          defaultValue={tag}
          required={true}
          maxLength={100}
        />
      )}
    </fieldset>
  );
}

// A Zotero Collection list's settings, for its owner: its name, whether it
// is checkable and through which tag, then discarding the waiting changes
// and removing the list.
function ZoteroListSettings({
  questId,
  zotero,
}: {
  readonly questId: QuestId;
  readonly zotero: ZoteroList;
}): JSX.Element {
  const {
    state,
    nativeAction,
    submit,
    pending: saving,
    problem: updateProblem,
  } = useFormAction(saveZoteroListSettingsAction, {});
  const {
    name: nameDraft,
    tag: tagDraft,
    checkable: checkableDraft,
  } = state.draft ?? {};
  const [checkable, setCheckable] = useState<boolean>(
    checkableDraft === "on" || zotero.checkmarkTag !== undefined,
  );
  const [busy, startBusy] = useTransition();
  const [said, setSaid] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  const { list } = zotero;
  const discard = useCallback((): void => {
    setSaid(undefined);
    setProblem(undefined);
    startBusy(async () => {
      const result = await withUpdateFeedback(
        () => discardZoteroChangesAction(questId, list.id),
        (message) => ({ ok: false, message }),
      );
      if (result.ok) {
        setSaid(result.message);
      } else {
        setProblem(result.message);
      }
    });
  }, [list.id, questId]);
  const remove = useCallback((): void => {
    setProblem(undefined);
    startBusy(async () => {
      const result = await withUpdateFeedback(
        () => removeZoteroListAction(questId, list.id),
        (message) => ({ ok: false, message }),
      );
      if (!result.ok) {
        setProblem(result.message);
      }
    });
  }, [list.id, questId]);
  return (
    <div className="flex flex-col gap-3">
      <form
        action={nativeAction}
        onSubmit={submit}
        className="flex flex-col gap-3"
        aria-label={COPY.title}
      >
        <input name="questId" type="hidden" value={questId} />
        <input name="listId" type="hidden" value={list.id} />
        <TextField
          label={COPY.name}
          hint={COPY.nameHint}
          name="name"
          defaultValue={nameDraft ?? list.name}
          required={true}
          maxLength={80}
        />
        <FieldHint>{COPY.collection(zotero.collectionName)}</FieldHint>
        <CheckableFields
          checkable={checkable}
          tag={tagDraft ?? zotero.checkmarkTag}
          onCheckable={setCheckable}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>
            {COPY.save}
          </Button>
        </div>
        <FormStatus icon="alert">{updateProblem ?? state.error}</FormStatus>
        <FormStatus>{state.saved}</FormStatus>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        {zotero.pending > 0 && (
          <ConfirmDialog
            trigger={
              <Button variant="quiet" disabled={busy}>
                {COPY.discard}
              </Button>
            }
            title={COPY.discardConfirm.title}
            description={COPY.discardConfirm.description}
            confirmLabel={COPY.discardConfirm.confirm}
            cancelLabel={COPY.discardConfirm.cancel}
            onConfirm={discard}
          />
        )}
        <ConfirmDialog
          trigger={
            <Button variant="quiet" disabled={busy}>
              {COPY.remove}
            </Button>
          }
          title={COPY.removeConfirm.title}
          description={COPY.removeConfirm.description}
          confirmLabel={COPY.removeConfirm.confirm}
          cancelLabel={COPY.removeConfirm.cancel}
          onConfirm={remove}
          variant="danger"
        />
      </div>
      <FormStatus>{said}</FormStatus>
      {problem !== undefined && <Alert>{problem}</Alert>}
    </div>
  );
}

export { CheckableFields, ZoteroListSettings };
