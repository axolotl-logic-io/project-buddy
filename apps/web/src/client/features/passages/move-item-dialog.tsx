"use client";

import type { JSX } from "react";
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import { grimoireOption } from "@/client/shared/passage-destination.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import {
  DialogActions,
  DialogCancel,
} from "@/client/shared/ui/dialog-actions.tsx";
import { SelectField } from "@/client/shared/ui/field.tsx";
import type { MovePassage } from "@/shared/contracts/passages/move-choices.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { FieldHint } from "@/shared/presentation/ui/field-hint.tsx";
import { Alert } from "@/shared/presentation/ui/form-message.tsx";

import type { ItemMoveDialogProps } from "./item-move-state.ts";

function taskHint(
  item: Spell,
  destination: MovePassage,
  current: GrimoireId,
): string {
  const { list, quest } = destination;
  if (list.type !== "task") {
    if (item.taskNumber !== null) {
      return PASSAGES_COPY.leavesTasks(
        list.name,
        item.recurring || item.checkedOff,
      );
    }
    return "";
  }
  if (item.taskNumber === null) {
    return PASSAGES_COPY.becomesTask(quest.name, quest.nextTaskNumber);
  }
  if (quest.id === current) {
    return PASSAGES_COPY.sameTaskNumber(quest.name, item.taskNumber);
  }
  return PASSAGES_COPY.newTaskNumber(quest.name, quest.nextTaskNumber);
}

function ItemMoveDialog({
  type,
  item,
  open,
  setOpen,
  busy,
  closed,
  submit,
  problem,
  quests,
  questId,
  destination,
  destinationGrimoire,
  chooseGrimoire,
  passageField,
}: ItemMoveDialogProps): JSX.Element | null {
  if (item === undefined) {
    return null;
  }
  const copy = PASSAGES_COPY.move(type);
  let hint = "";
  let { options } = passageField;
  if (destination === undefined) {
    options = [{ value: "", label: PASSAGES_COPY.noMovePassages }];
  } else {
    hint = taskHint(item, destination, questId);
  }
  return (
    <FormDialog
      title={copy.title}
      description={copy.description}
      closeLabel={PASSAGES_COPY.close}
      closeDisabled={busy}
      trigger={null}
      open={open}
      onOpenChange={setOpen}
      onCloseAutoFocus={closed}
    >
      <figure className="flex min-w-0 flex-col gap-1.5">
        <figcaption className="label-caps label-case font-label font-semibold text-label-ink text-sm tracking-(--label-tracking)">
          {copy.original}
        </figcaption>
        <blockquote className="wrap-anywhere border-(color:--rubric) whitespace-pre-wrap border-s-3 py-1 ps-3">
          {item.text}
        </blockquote>
      </figure>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <SelectField
          label={PASSAGES_COPY.fields.quest}
          name="quest"
          value={destinationGrimoire}
          onValueChange={chooseGrimoire}
          disabled={busy}
          options={quests.map((each) => {
            let { name } = each;
            if (each.id === questId) {
              name = PASSAGES_COPY.thisGrimoire(name);
            }
            return grimoireOption({ ...each, name }, !each.active);
          })}
        />
        <SelectField
          label={PASSAGES_COPY.fields.list}
          name="list"
          {...passageField}
          disabled={busy || destination === undefined}
          options={options}
        />
        {hint !== "" && <FieldHint aria-live="polite">{hint}</FieldHint>}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <DialogActions>
          <DialogCancel disabled={busy}>{PASSAGES_COPY.cancel}</DialogCancel>
          <Button
            type="submit"
            busy={busy}
            disabled={busy || destination === undefined}
            icon="move-item"
          >
            {copy.title}
          </Button>
        </DialogActions>
      </form>
    </FormDialog>
  );
}

export { ItemMoveDialog };
