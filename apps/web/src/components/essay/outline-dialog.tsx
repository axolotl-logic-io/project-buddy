"use client";

import { type JSX, type SubmitEvent, useCallback } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import {
  NODE_ID,
  type NodeId,
  type OutlineChange,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
  PARAGRAPH_MAX,
} from "@/essays/outline.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

import type { OutlineDialogMode } from "./outline-view.ts";

function OutlineDialog({
  mode,
  nodes,
  busy,
  problem,
  close,
  submit,
  restoreFocus,
}: {
  readonly mode: OutlineDialogMode;
  readonly nodes: readonly OutlineNode[];
  readonly busy: boolean;
  readonly problem: string;
  readonly close: () => void;
  readonly submit: (change: OutlineChange) => void;
  readonly restoreFocus: (event: Event) => void;
}): JSX.Element {
  const { kind } = mode;
  const onSubmit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const name = String(form.get("name") ?? "");
      if (kind === "rename") {
        submit({ kind: "rename", id: mode.node.id, name });
      } else if (kind === "move") {
        const parentId =
          NODE_ID.safeParse(form.get("destination")).data ?? null;
        submit({ kind: "move", id: mode.node.id, to: { parentId } });
      } else if (kind === "section") {
        submit({ kind: "add", after: mode.after, node: { kind, name } });
      } else if (kind === "paragraph") {
        submit({
          kind: "add",
          after: mode.after,
          node: { kind, content: String(form.get("content") ?? "") },
        });
      }
    },
    [kind, mode, submit],
  );
  const onOpenChange = useCallback(
    (open: boolean): void => {
      if (!open) {
        close();
      }
    },
    [close],
  );
  let title: string = COPY.addSection;
  let initialName: string | undefined;
  if (kind === "paragraph") {
    title = COPY.addParagraph;
  } else if (kind === "rename") {
    title = COPY.rename;
    if (mode.node.kind === "section") {
      initialName = mode.node.name;
    }
  } else if (kind === "move") {
    title = COPY.moveTo;
  }
  const sections = nodes.filter((node) => node.kind === "section");
  const excluded = new Set<NodeId>();
  if (kind === "move") {
    excluded.add(mode.node.id);
    for (const node of outlineBranch(outlineChildren(nodes), mode.node.id)) {
      excluded.add(node.id);
    }
  }
  const path = new Map<NodeId | null, string>();
  for (const section of sections) {
    const parent = path.get(section.parentId);
    let label = section.name;
    if (parent !== undefined) {
      label = `${parent} / ${label}`;
    }
    path.set(section.id, label);
  }
  return (
    <FormDialog
      title={title}
      closeLabel={COPY.close}
      trigger={null}
      open={true}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={restoreFocus}
    >
      <form className="essay-dialog" onSubmit={onSubmit}>
        {kind === "paragraph" && (
          <TextAreaField
            label={COPY.paragraphText}
            name="content"
            rows={6}
            required={true}
            maxLength={PARAGRAPH_MAX}
          />
        )}
        {(kind === "section" || kind === "rename") && (
          <TextField
            label={COPY.sectionName}
            name="name"
            defaultValue={initialName}
            required={true}
            maxLength={80}
          />
        )}
        {kind === "move" && (
          <SelectField
            label={COPY.destination}
            name="destination"
            defaultValue={mode.node.parentId ?? ""}
          >
            <option value="">{COPY.root}</option>
            {sections
              .filter(({ id }) => !excluded.has(id))
              .map(({ id }) => (
                <option key={id} value={id}>
                  {path.get(id)}
                </option>
              ))}
          </SelectField>
        )}
        {problem !== "" && <Alert>{problem}</Alert>}
        <Button type="submit" disabled={busy}>
          {COPY.save}
        </Button>
      </form>
    </FormDialog>
  );
}

export { OutlineDialog };
