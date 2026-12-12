"use client";

import {
  type ClipboardEvent,
  type JSX,
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { type Citation, citationMarker } from "@/essays/citation.ts";
import { citationParts } from "@/essays/paragraph.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

import {
  paragraphCaret,
  plainProse,
  readProse,
  setCaret,
} from "./paragraph-dom.ts";

function paintChips(
  field: HTMLElement,
  {
    busy,
    selectedMarker,
  }: { readonly busy: boolean; readonly selectedMarker: string | undefined },
  citations: ReadonlyMap<string, Citation>,
): void {
  for (const chip of field.querySelectorAll<HTMLButtonElement>(
    "[data-marker]",
  )) {
    const { marker } = chip.dataset;
    const citation = citations.get(marker ?? "");
    const text = citation?.text ?? "…";
    const missing = citation === undefined || citation.referenceId === null;
    let label = COPY.citationName(text);
    let shown = `[${text}]`;
    if (missing) {
      label = COPY.missingCitationName(label);
      shown = `${shown} · ${COPY.noLongerInZotero}`;
    }
    chip.setAttribute("aria-label", label);
    chip.setAttribute("data-missing", String(missing));
    chip.setAttribute("data-selected", String(marker === selectedMarker));
    chip.disabled = citation === undefined || busy;
    if (chip.textContent !== shown) {
      chip.textContent = shown;
    }
  }
}

const CITATION_CHIP =
  "inline-block min-h-citation max-w-full cursor-pointer wrap-anywhere rounded-control bg-primary/15 px-1.5 align-baseline font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1 data-[missing=true]:bg-field/70 data-[missing=true]:text-muted data-[selected=true]:outline-2 data-[selected=true]:outline-primary data-[selected=true]:outline-offset-1";

function ParagraphField({
  draft,
  citations,
  selectedMarker,
  busy,
  fieldRef,
  onCaret,
  onText,
  onCitation,
}: {
  readonly draft: string;
  readonly citations: readonly Citation[];
  readonly selectedMarker: string | undefined;
  readonly busy: boolean;
  readonly fieldRef: RefObject<HTMLDivElement | null>;
  readonly onCaret: (offset: number) => void;
  readonly onText: (text: string) => void;
  readonly onCitation: (marker: string, chip: HTMLButtonElement) => void;
}): JSX.Element {
  const composingRef = useRef<boolean>(false);
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field === null || composingRef.current) {
      return;
    }
    if (readProse(field) !== draft) {
      const focus = document.activeElement === field;
      const offset = paragraphCaret(field);
      const content = document.createDocumentFragment();
      for (const { text, marker } of citationParts(draft, citations)) {
        if (marker === undefined) {
          content.append(text);
        } else {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.contentEditable = "false";
          chip.className = CITATION_CHIP;
          chip.setAttribute("data-marker", marker);
          content.append(chip);
        }
      }
      if (draft.endsWith("\n")) {
        content.append(document.createElement("br"));
      }
      field.replaceChildren(content);
      if (focus) {
        setCaret(field, offset);
      }
    }
    paintChips(
      field,
      { busy, selectedMarker },
      new Map(
        citations.map((citation) => [citationMarker(citation.id), citation]),
      ),
    );
  }, [busy, citations, draft, fieldRef, selectedMarker]);

  const input = useCallback(
    (event: SyntheticEvent<HTMLDivElement>): void => {
      if (composingRef.current === false) {
        onText(readProse(event.currentTarget));
      }
    },
    [onText],
  );
  const startComposition = useCallback((): void => {
    composingRef.current = true;
  }, []);
  const endComposition = useCallback(
    (event: SyntheticEvent<HTMLDivElement>): void => {
      composingRef.current = false;
      input(event);
    },
    [input],
  );
  const paste = useCallback(
    (event: ClipboardEvent<HTMLDivElement>): void => {
      event.preventDefault();
      const selection = globalThis.getSelection();
      if (busy || selection === null || selection.rangeCount === 0) {
        return;
      }
      // Paste plain text at the selection. Strip marker delimiters from
      // external text.
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(
        document.createTextNode(
          plainProse(event.clipboardData.getData("text/plain")),
        ),
      );
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      onText(readProse(event.currentTarget));
    },
    [busy, onText],
  );
  const rememberCaret = useCallback(
    (event: SyntheticEvent<HTMLDivElement>): void => {
      onCaret(paragraphCaret(event.currentTarget));
    },
    [onCaret],
  );
  const activateCitation = useEffectEvent((event: MouseEvent): void => {
    if (event.target instanceof Element) {
      const chip = event.target.closest("button");
      const { marker } = chip?.dataset ?? {};
      if (chip instanceof HTMLButtonElement && marker !== undefined && !busy) {
        onCitation(marker, chip);
      }
    }
  });
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (field === null) {
      return;
    }
    function activate(event: MouseEvent): void {
      activateCitation(event);
    }
    field.addEventListener("click", activate);
    return (): void => {
      field.removeEventListener("click", activate);
    };
  }, [fieldRef]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: The multiline editing host contains interactive inline citations.
    <div
      ref={fieldRef}
      className="wrap-anywhere supports-[field-sizing:content]:field-sizing-content max-h-96 min-h-48 w-full min-w-0 resize-y overflow-y-auto whitespace-pre-wrap rounded-control border border-primary bg-field p-3 font-heading text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 supports-[field-sizing:content]:min-h-40"
      tabIndex={0}
      role="textbox"
      aria-label={COPY.paragraphText}
      aria-multiline="true"
      aria-readonly={busy}
      contentEditable={!busy}
      onInput={input}
      onCompositionStart={startComposition}
      onCompositionEnd={endComposition}
      onPaste={paste}
      onBlur={rememberCaret}
    />
  );
}

export { ParagraphField };
