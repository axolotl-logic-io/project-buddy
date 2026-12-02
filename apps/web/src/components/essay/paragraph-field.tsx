"use client";

import { type ChangeEvent, type JSX, type RefObject, useCallback } from "react";
import { citationParts, type ParagraphView } from "@/essays/paragraph.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

// Preserve markers in the unchanged text on either side of a native edit.
// When an edit touches a citation itself, the remaining characters are prose.
function reconcile(
  parts: ReturnType<typeof citationParts>,
  previous: string,
  current: string,
  caret: number,
): string {
  let tail = 0;
  while (
    tail < current.length - caret &&
    tail < previous.length &&
    current.at(-tail - 1) === previous.at(-tail - 1)
  ) {
    tail += 1;
  }
  let head = 0;
  while (
    head < caret &&
    head < previous.length - tail &&
    current.at(head) === previous.at(head)
  ) {
    head += 1;
  }

  let offset = 0;
  let result = "";
  let copied = 0;
  for (const { text, marker } of parts) {
    const end = offset + text.length;
    if (marker !== undefined && end <= head) {
      result += current.slice(copied, offset) + marker;
      copied = end;
    } else if (marker !== undefined && offset >= previous.length - tail) {
      const start = current.length - (previous.length - offset);
      result += current.slice(copied, start) + marker;
      copied = start + text.length;
    }
    offset = end;
  }
  return result + current.slice(copied);
}

function ParagraphField({
  saved,
  draft,
  busy,
  fieldRef,
  onText,
}: {
  readonly saved: ParagraphView | undefined;
  readonly draft: string;
  readonly busy: boolean;
  readonly fieldRef: RefObject<HTMLTextAreaElement | null>;
  readonly onText: (text: string) => void;
}): JSX.Element {
  const parts = citationParts(draft, saved?.citations ?? []);
  const value = parts.map(({ text }) => text).join("");
  const onChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>): void => {
      const { value: next, selectionStart } = event.currentTarget;
      onText(reconcile(parts, value, next, selectionStart));
    },
    [onText, parts, value],
  );

  return (
    <textarea
      ref={fieldRef}
      className="paragraph-field"
      aria-label={COPY.paragraphText}
      readOnly={busy}
      value={value}
      onChange={onChange}
    />
  );
}

export { ParagraphField };
