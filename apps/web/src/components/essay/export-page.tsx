"use client";

import Link from "next/link";
import { Switch, Tabs } from "radix-ui";
import { type JSX, useCallback, useId, useMemo, useRef, useState } from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { EssayExport } from "@/essays/essay-export.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import {
  type ExportBlock,
  exportBlocks,
  exportFilename,
  exportMarkdown,
  exportPlain,
} from "@/essays/export-formats.ts";
import { essayPath } from "@/essays/paragraph.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";

type Format = "rich" | "plain" | "markdown" | "word";
const FORMATS: readonly Format[] = ["rich", "plain", "markdown", "word"];
type Feedback =
  | "copied"
  | "clipboard-refused"
  | "preparing"
  | "download-failed";

function saveDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, DOWNLOAD_URL_LIFETIME_MS);
}

function selectPreview(preview: HTMLElement | null): void {
  const selection = globalThis.getSelection();
  if (preview === null || selection === null) {
    return;
  }
  preview.focus();
  const range = document.createRange();
  range.selectNodeContents(preview);
  selection.removeAllRanges();
  selection.addRange(range);
}

const DOWNLOAD_URL_LIFETIME_MS = 1000;
const MAX_VISUAL_DEPTH = 6;

function clipboardHtml(preview: HTMLDivElement | null): string {
  const original = preview?.firstElementChild;
  const copy = original?.cloneNode(true);
  if (
    !(copy instanceof HTMLElement) ||
    original === null ||
    original === undefined
  ) {
    return "";
  }
  const typography = getComputedStyle(original);
  copy.style.fontFamily = typography.fontFamily;
  copy.style.fontSize = typography.fontSize;
  copy.style.lineHeight = typography.lineHeight;
  copy.style.whiteSpace = "pre-wrap";
  for (const [index, child] of Array.from(copy.children).entries()) {
    const source = original.children.item(index);
    if (source !== null && child instanceof HTMLElement) {
      const style = getComputedStyle(source);
      child.style.textAlign = style.textAlign;
      child.style.textIndent = style.textIndent;
      child.style.paddingInlineStart = style.paddingInlineStart;
      child.style.margin = style.margin;
      child.style.fontStyle = style.fontStyle;
      child.style.fontSize = style.fontSize;
    }
  }
  return copy.outerHTML;
}

function previewBlock({ key, kind, depth, runs }: ExportBlock): JSX.Element {
  let offset = 0;
  return (
    <p
      key={key}
      data-kind={kind}
      data-depth={Math.min(depth, MAX_VISUAL_DEPTH)}
    >
      {runs.map(({ text, italic }) => {
        const from = offset;
        offset += text.length;
        if (italic) {
          return <i key={from}>{text}</i>;
        }
        return <span key={from}>{text}</span>;
      })}
    </p>
  );
}

function WordPreview({
  blocks,
}: {
  readonly blocks: readonly ExportBlock[];
}): JSX.Element {
  const works = blocks.findIndex(({ kind }) => kind === "works-cited");
  if (works === -1) {
    return (
      <div className="essay-export-word-sheet">{blocks.map(previewBlock)}</div>
    );
  }
  return (
    <>
      <div className="essay-export-word-sheet">
        {blocks.slice(0, works).map(previewBlock)}
      </div>
      <div className="essay-export-word-sheet">
        {blocks.slice(works).map(previewBlock)}
      </div>
    </>
  );
}

function ExportPage({
  address,
  essay,
}: {
  readonly address: EssayAddress;
  readonly essay: EssayExport;
}): JSX.Element {
  const [format, setFormat] = useState<Format>("rich");
  const [headings, setHeadings] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const requestRef = useRef(0);
  const previewRef = useRef<HTMLDivElement>(null);
  const switchId = useId();
  const blocks = useMemo(
    () => exportBlocks(essay, headings),
    [essay, headings],
  );
  const isCopy = format === "plain" || format === "rich";
  let extension: "md" | "docx" = "md";
  if (format === "word") {
    extension = "docx";
  }
  const filename = exportFilename(essay.title, extension);
  let action: string = COPY.copy;
  if (!isCopy) {
    action = COPY.download(filename);
  } else if (feedback === "copied") {
    action = COPY.copied;
  }

  const resetFeedback = useCallback((): void => {
    requestRef.current += 1;
    setFeedback(undefined);
  }, []);

  const chooseFormat = useCallback(
    (value: string): void => {
      const next = FORMATS.find((item) => item === value);
      if (next !== undefined && next !== format) {
        resetFeedback();
        setFormat(next);
      }
    },
    [format, resetFeedback],
  );

  const chooseHeadings = useCallback(
    (checked: boolean): void => {
      resetFeedback();
      setHeadings(checked);
    },
    [resetFeedback],
  );

  const performExport = useCallback(async (): Promise<void> => {
    const attempt = requestRef.current + 1;
    requestRef.current = attempt;
    setFeedback(undefined);
    try {
      switch (format) {
        case "plain":
          await navigator.clipboard.writeText(exportPlain(blocks));
          break;
        case "rich":
          await navigator.clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([clipboardHtml(previewRef.current)], {
                type: "text/html",
              }),
              "text/plain": new Blob([exportPlain(blocks)], {
                type: "text/plain",
              }),
            }),
          ]);
          break;
        case "markdown":
          saveDownload(
            new Blob([exportMarkdown(blocks)], {
              type: "text/markdown;charset=utf-8",
            }),
            filename,
          );
          return;
        default: {
          setFeedback("preparing");
          const { exportWord } = await import("@/essays/export-word.ts");
          saveDownload(await exportWord(blocks), filename);
          if (requestRef.current === attempt) {
            setFeedback(undefined);
          }
          return;
        }
      }
      if (requestRef.current === attempt) {
        setFeedback("copied");
      }
    } catch {
      if (requestRef.current !== attempt) {
        return;
      }
      if (isCopy) {
        setFeedback("clipboard-refused");
        selectPreview(previewRef.current);
      } else {
        setFeedback("download-failed");
      }
    }
  }, [blocks, filename, format, isCopy]);
  const exportNow = useCallback((): void => {
    reportAsyncEventFailure(performExport());
  }, [performExport]);

  return (
    <article className="essay-export page-workspace quest-folio list-page">
      <FrameCorners />
      <header>
        <Link className="list-page-back" href={essayPath(address)}>
          <Icon name="chevron-left" />
          <span className="list-page-back-name">{essay.title}</span>
        </Link>
        <h2 className="quest-focus-title">{COPY.export}</h2>
      </header>
      <Tabs.Root
        value={format}
        onValueChange={chooseFormat}
        className="essay-export-layout"
      >
        <Tabs.List
          aria-label={COPY.exportFormats}
          className="essay-export-tabs"
        >
          {FORMATS.map((name) => (
            <Tabs.Trigger key={name} value={name}>
              {COPY[name]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <div className="essay-export-setting">
          <Switch.Root
            id={switchId}
            className="essay-export-switch"
            checked={headings}
            onCheckedChange={chooseHeadings}
          >
            <Switch.Thumb />
          </Switch.Root>
          <label htmlFor={switchId}>{COPY.topicHeadings}</label>
        </div>
        {essay.omitted.length > 0 && (
          <Notice>{COPY.topicsOmitted(essay.omitted)}</Notice>
        )}
        {FORMATS.map((name) => (
          <Tabs.Content key={name} value={name} className="essay-export-panel">
            {format === name && (
              <div
                ref={previewRef}
                tabIndex={-1}
                className="essay-export-preview"
                data-format={name}
              >
                {name === "rich" && <div>{blocks.map(previewBlock)}</div>}
                {name === "plain" && <pre>{exportPlain(blocks)}</pre>}
                {name === "markdown" && <pre>{exportMarkdown(blocks)}</pre>}
                {name === "word" && <WordPreview blocks={blocks} />}
              </div>
            )}
          </Tabs.Content>
        ))}
        <div className="essay-export-dock">
          <FormStatus>
            {feedback === "copied" && (
              <span className="sr-only">{COPY.copied}</span>
            )}
            {feedback === "preparing" && COPY.preparingDownload}
          </FormStatus>
          {feedback === "clipboard-refused" && (
            <Alert>{COPY.clipboardRefused}</Alert>
          )}
          {feedback === "download-failed" && (
            <Alert>{COPY.downloadFailed}</Alert>
          )}
          <Button onClick={exportNow} disabled={feedback === "preparing"}>
            {action}
          </Button>
        </div>
      </Tabs.Root>
    </article>
  );
}

export { ExportPage };
