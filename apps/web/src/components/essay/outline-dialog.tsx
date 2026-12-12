"use client";

import { type JSX, type SubmitEvent, useCallback, useRef } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { SelectField, TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import {
  NODE_ID,
  type NodeId,
  type OutlineChange,
  type OutlineNode,
  outlineBranch,
  outlineChildren,
} from "@/essays/outline.ts";
import { LIST_WORD_MAX } from "@/lists/list.ts";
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
  const formRef = useRef<HTMLFormElement>(null);
  const focusField = useCallback((event: Event): void => {
    const field = formRef.current?.querySelector("input, select");
    if (field instanceof HTMLElement) {
      event.preventDefault();
      field.focus();
    }
  }, []);
  const onSubmit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const name = String(form.get("name") ?? "");
      if (mode.kind === "topic") {
        submit({
          kind: "add",
          after: mode.after,
          inside: mode.inside,
          node: { kind: mode.kind, name },
        });
      } else if (mode.kind === "rename") {
        submit({ kind: "rename", id: mode.node.id, name });
      } else {
        const parentId =
          NODE_ID.safeParse(form.get("destination")).data ?? null;
        submit({ kind: "move", id: mode.node.id, to: { parentId } });
      }
    },
    [mode, submit],
  );
  const onOpenChange = useCallback(
    (open: boolean): void => {
      if (!open) {
        close();
      }
    },
    [close],
  );
  let title: string = COPY.addTopic;
  let initialName: string | undefined;
  if (kind === "rename") {
    title = COPY.rename;
    if (mode.node.kind === "topic") {
      initialName = mode.node.name;
    }
  } else if (kind === "move") {
    title = COPY.moveTo;
  }
  const topics = nodes.filter((node) => node.kind === "topic");
  const excluded = new Set<NodeId>();
  if (kind === "move") {
    excluded.add(mode.node.id);
    for (const node of outlineBranch(outlineChildren(nodes), mode.node.id)) {
      excluded.add(node.id);
    }
  }
  const path = new Map<NodeId | null, string>();
  for (const topic of topics) {
    const parent = path.get(topic.parentId);
    let label = topic.name;
    if (parent !== undefined) {
      label = `${parent} / ${label}`;
    }
    path.set(topic.id, label);
  }
  return (
    <FormDialog
      title={title}
      closeLabel={COPY.close}
      trigger={null}
      open={true}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={focusField}
      onCloseAutoFocus={restoreFocus}
    >
      <form ref={formRef} className="grid gap-3" onSubmit={onSubmit}>
        {(kind === "topic" || kind === "rename") && (
          <TextField
            label={COPY.topicName}
            name="name"
            defaultValue={initialName}
            required={true}
            maxLength={LIST_WORD_MAX}
          />
        )}
        {kind === "move" && (
          <SelectField
            label={COPY.destination}
            name="destination"
            defaultValue={mode.node.parentId ?? ""}
            options={[
              { value: "", label: COPY.root },
              ...topics
                .filter(({ id }) => !excluded.has(id))
                .map(({ id }) => ({ value: id, label: path.get(id) ?? "" })),
            ]}
          />
        )}
        {problem !== "" && <Alert>{problem}</Alert>}
        <Button className="justify-self-start" type="submit" disabled={busy}>
          {COPY.save}
        </Button>
      </form>
    </FormDialog>
  );
}

export { OutlineDialog };
