"use client";

import { Tabs } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { BackLink } from "@/components/ui/back-link.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Heading } from "@/components/ui/typography.tsx";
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
const TOPIC_INDENT = [
  "",
  "",
  "ps-export-topic-1",
  "ps-export-topic-2",
  "ps-export-topic-3",
  "ps-export-topic-4",
  "ps-export-topic-5",
];
const PREVIEW_SURFACE =
  "rounded-control border border-line bg-field text-foreground";
const WORD_SHEET = `${PREVIEW_SURFACE} export-word-sheet whitespace-pre-wrap p-export-paper font-export-serif text-export-word not-first:mt-3`;
const FORMAT_TAB =
  "min-h-(--target-size) min-w-0 whitespace-nowrap font-action text-action-ink text-export-tab not-first:border-line not-first:border-s focus-visible:outline-offset-export-tab data-[state=active]:bg-action-fill data-[state=active]:text-on-action";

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
  copy.style.cssText = `
    ${copy.style.cssText}
    font-family: ${typography.fontFamily};
    font-size: ${typography.fontSize};
    line-height: ${typography.lineHeight};
    white-space: pre-wrap;
  `;
  for (const [index, child] of Array.from(copy.children).entries()) {
    const source = original.children.item(index);
    if (source !== null && child instanceof HTMLElement) {
      const style = getComputedStyle(source);
      child.style.cssText = `
        ${child.style.cssText}
        text-align: ${style.textAlign};
        text-indent: ${style.textIndent};
        padding-inline-start: ${style.paddingInlineStart};
        margin: ${style.margin};
        font-style: ${style.fontStyle};
        font-size: ${style.fontSize};
      `;
    }
  }
  return copy.outerHTML;
}

function previewAppearance(format: Format): string {
  if (format === "word") {
    return "";
  }
  const surface = `${PREVIEW_SURFACE} px-4 py-3`;
  if (format === "rich") {
    return `${surface} export-rich-sheet font-export-serif text-base leading-export-rich`;
  }
  return surface;
}

function previewBlock(
  { key, kind, depth, runs }: ExportBlock,
  format: "rich" | "word",
): JSX.Element {
  let layout = "";
  if (kind === "topic") {
    layout = `italic ${TOPIC_INDENT[Math.min(depth, TOPIC_INDENT.length - 1)] ?? ""}`;
  } else if (kind === "title") {
    layout = "text-center";
    if (format === "rich") {
      layout += " mb-export-paragraph text-export-heading";
    }
  } else if (kind === "works-cited") {
    layout = "text-center";
    if (format === "rich") {
      layout += " mt-export-paragraph";
    }
  } else if (kind === "paragraph") {
    layout = "indent-export-text";
    if (format === "rich") {
      layout = "mb-export-paragraph indent-0";
    }
  } else {
    layout = "ps-export-hanging indent-export-hanging";
  }
  let offset = 0;
  return (
    <p key={key} data-kind={kind} className={layout}>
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
      <div className={WORD_SHEET}>
        {blocks.map((block) => previewBlock(block, "word"))}
      </div>
    );
  }
  return (
    <>
      <div className={WORD_SHEET}>
        {blocks.slice(0, works).map((block) => previewBlock(block, "word"))}
      </div>
      <div className={WORD_SHEET}>
        {blocks.slice(works).map((block) => previewBlock(block, "word"))}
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
  const switchId = useId();
  const [feedback, setFeedback] = useState<Feedback>();
  const requestRef = useRef(0);
  const previewRef = useRef<HTMLDivElement>(null);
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
    (event: ChangeEvent<HTMLInputElement>): void => {
      resetFeedback();
      setHeadings(event.currentTarget.checked);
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
    <PageWorkspace
      inset="quest"
      as="article"
      flow="grid gap-2"
      className="mx-auto w-full max-w-3xl list-page"
    >
      <header>
        <BackLink href={essayPath(address)}>{essay.title}</BackLink>
        <Heading size="folio">{COPY.export}</Heading>
      </header>
      <Tabs.Root
        value={format}
        onValueChange={chooseFormat}
        className="grid min-w-0 gap-2"
      >
        <Tabs.List
          aria-label={COPY.exportFormats}
          className="grid grid-cols-4 overflow-hidden rounded-control border border-line bg-surface"
        >
          {FORMATS.map((name) => (
            <Tabs.Trigger className={FORMAT_TAB} key={name} value={name}>
              {COPY[name]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <label
          className="flex min-h-(--target-size) w-fit cursor-pointer items-center gap-2 font-action text-action-ink"
          htmlFor={switchId}
        >
          <Switch checked={headings} id={switchId} onChange={chooseHeadings} />
          {COPY.topicHeadings}
        </label>
        {essay.omitted.length > 0 && (
          <Notice>{COPY.topicsOmitted(essay.omitted)}</Notice>
        )}
        {FORMATS.map((name) => (
          <Tabs.Content
            key={name}
            value={name}
            className="wrap-anywhere max-h-export-preview min-w-0 overflow-auto focus-visible:outline-offset-export-preview"
          >
            {format === name && (
              <div
                ref={previewRef}
                tabIndex={-1}
                className={`wrap-anywhere min-w-0 ${previewAppearance(name)}`}
                data-format={name}
              >
                {name === "rich" && (
                  <div>
                    {blocks.map((block) => previewBlock(block, "rich"))}
                  </div>
                )}
                {name === "plain" && (
                  <pre className="m-0 whitespace-pre-wrap font-inherit">
                    {exportPlain(blocks)}
                  </pre>
                )}
                {name === "markdown" && (
                  <pre className="m-0 whitespace-pre-wrap font-export-mono text-sm leading-export-code">
                    {exportMarkdown(blocks)}
                  </pre>
                )}
                {name === "word" && <WordPreview blocks={blocks} />}
              </div>
            )}
          </Tabs.Content>
        ))}
        <div className="grid gap-2 border-line border-t bg-surface p-2">
          <p className="sr-only" role="status">
            {feedback === "copied" && COPY.copied}
          </p>
          <FormStatus icon="more">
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
    </PageWorkspace>
  );
}

export { ExportPage };
