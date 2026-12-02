const OBJECT_REPLACEMENT = /\uFFFC/gu;

function plainProse(text: string): string {
  return text.replace(OBJECT_REPLACEMENT, "");
}

interface Point {
  readonly node: Node;
  readonly offset: number;
}

// Native edits may introduce blocks or line breaks. A terminal BR is the
// browser's placeholder to keep the empty line editable.
function readProse(container: ParentNode, end?: Point): string {
  let prose = "";
  let started = false;
  let afterBlock = false;
  for (const [index, child] of Array.from(container.childNodes).entries()) {
    if (container === end?.node && index === end.offset) {
      break;
    }
    const block = child instanceof HTMLElement && child.matches("div, p");
    if (child instanceof Text && child.data !== "") {
      if (afterBlock) {
        prose += "\n";
      }
      if (child === end?.node) {
        return prose + plainProse(child.data.slice(0, end.offset));
      }
      prose += plainProse(child.data);
      afterBlock = false;
      started = true;
    } else if (child instanceof HTMLElement) {
      if (started && (block || afterBlock)) {
        prose += "\n";
      }
      const { marker } = child.dataset;
      if (marker !== undefined) {
        prose += marker;
      } else if (child instanceof HTMLBRElement) {
        if (child !== container.lastChild) {
          prose += "\n";
        }
      } else {
        prose += readProse(child, end);
      }
      if (end !== undefined && child.contains(end.node)) {
        return prose;
      }
      afterBlock = block;
      started = true;
    }
  }
  return prose;
}

function paragraphCaret(field: HTMLElement): number {
  const selection = document.getSelection();
  if (selection === null || selection.rangeCount === 0) {
    return readProse(field).length;
  }
  const { endContainer, endOffset } = selection.getRangeAt(0);
  if (!field.contains(endContainer)) {
    return readProse(field).length;
  }
  return readProse(field, { node: endContainer, offset: endOffset }).length;
}

// Programmatic changes render a flat sequence of text nodes and chips.
function setCaret(field: HTMLElement, offset: number): void {
  const selection = document.getSelection();
  if (selection === null) {
    return;
  }
  let remaining = offset;
  for (const child of field.childNodes) {
    if (child instanceof Text) {
      if (remaining <= child.data.length) {
        selection.collapse(child, Math.max(0, remaining));
        return;
      }
      remaining -= child.data.length;
    } else if (child instanceof HTMLElement) {
      const { marker } = child.dataset;
      remaining -= marker?.length ?? 0;
    }
  }
  selection.collapse(field, field.childNodes.length);
}

function focusParagraph(field: HTMLElement, offset: number): void {
  field.focus();
  setCaret(field, offset);
}

export { focusParagraph, paragraphCaret, plainProse, readProse, setCaret };
