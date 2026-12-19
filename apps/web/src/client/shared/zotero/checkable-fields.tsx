"use client";

import { type ChangeEvent, type JSX, useCallback } from "react";
import { TextField } from "@/client/shared/ui/field.tsx";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import { FieldHint } from "@/shared/presentation/ui/field-hint.tsx";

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
      <label className="flex min-h-target items-center gap-2">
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

export { CheckableFields };
