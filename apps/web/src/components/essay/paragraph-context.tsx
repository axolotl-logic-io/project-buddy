"use client";

import { type JSX, type ReactElement, useCallback } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { type ParagraphView, paragraphText } from "@/essays/paragraph.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

import { CONTEXT_MODE, type ContextMode } from "./paragraph-context-state.ts";

function ContextChoice({
  choice,
  selected,
  select,
}: {
  readonly choice: ContextMode;
  readonly selected: boolean;
  readonly select: (mode: ContextMode) => void;
}): JSX.Element {
  const choose = useCallback((): void => {
    select(choice);
  }, [choice, select]);
  let variant: "primary" | "secondary" = "secondary";
  if (selected) {
    variant = "primary";
  }
  return (
    <Button
      className="justify-start text-start"
      variant={variant}
      aria-pressed={selected}
      onClick={choose}
    >
      {selected === true && <Icon name="check" />}
      {COPY.contextModes[choice]}
    </Button>
  );
}

function ContextSheet({
  trigger,
  open,
  onOpenChange,
  mode,
  select,
}: {
  readonly trigger: ReactElement;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode: ContextMode;
  readonly select: (mode: ContextMode) => void;
}): JSX.Element {
  return (
    <FormDialog
      sheet={true}
      lightShade={true}
      title={COPY.contextTitle}
      closeLabel={COPY.close}
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="grid gap-1.5">
        {CONTEXT_MODE.options.map((choice) => (
          <ContextChoice
            key={choice}
            choice={choice}
            selected={mode === choice}
            select={select}
          />
        ))}
      </div>
    </FormDialog>
  );
}

function ContextParagraph({
  paragraph,
  position,
  busy,
  open,
}: {
  readonly paragraph: ParagraphView;
  readonly position: string | undefined;
  readonly busy: boolean;
  readonly open: (paragraph: ParagraphView) => void;
}): JSX.Element {
  const select = useCallback((): void => {
    open(paragraph);
  }, [open, paragraph]);
  const topic = paragraph.topic ?? COPY.root;
  let label = topic;
  if (position !== undefined) {
    label = COPY.contextTopic(position, topic);
  }
  return (
    <Button
      variant="quiet"
      className="wrap-anywhere block min-w-0 rounded-none border-0 border-line/50 border-s-2 px-3 py-1 text-start font-normal text-muted no-underline"
      disabled={busy}
      onClick={select}
    >
      <span className="font-heading text-sm italic">{label}</span>
      <span className="block whitespace-pre-wrap text-sm leading-relaxed">
        {paragraphText(paragraph)}
      </span>
    </Button>
  );
}

export { ContextParagraph, ContextSheet };
