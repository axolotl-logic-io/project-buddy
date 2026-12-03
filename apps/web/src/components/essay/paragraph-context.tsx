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
    <Button variant={variant} aria-pressed={selected} onClick={choose}>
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
      className="paragraph-context-sheet"
      overlayClassName="paragraph-context-veil"
      title={COPY.contextTitle}
      closeLabel={COPY.close}
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="paragraph-context-choices">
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
  const section = paragraph.section ?? COPY.root;
  let label = section;
  if (position !== undefined) {
    label = COPY.contextSection(position, section);
  }
  return (
    <Button
      variant="quiet"
      className="paragraph-context-preview"
      disabled={busy}
      onClick={select}
    >
      <span>{label}</span>
      <span className="paragraph-context-text">{paragraphText(paragraph)}</span>
    </Button>
  );
}

export { ContextParagraph, ContextSheet };
