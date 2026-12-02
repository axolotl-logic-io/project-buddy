"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type JSX, useCallback, useRef, useState, useTransition } from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
import { saveParagraphAction } from "@/essays/essay-actions.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import type { NodeId } from "@/essays/outline.ts";
import {
  essayPath,
  type ParagraphConflict,
  type ParagraphEditorView,
  type ParagraphTarget,
  type ParagraphView,
  type ParagraphWrite,
  paragraphPath,
  paragraphText,
} from "@/essays/paragraph.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { ContextParagraph, ContextSheet } from "./paragraph-context.tsx";
import {
  type ContextMode,
  readContext,
  rememberContext,
} from "./paragraph-context-state.ts";
import { ParagraphField } from "./paragraph-field.tsx";
import {
  type LeaveTarget,
  useDraftNavigation,
  useParagraphViewport,
} from "./paragraph-navigation.ts";

type Destination = LeaveTarget | { readonly kind: "previous" | "next" };

interface SaveIntent {
  readonly join?: boolean;
  readonly destination?: Destination | undefined;
}

function ConflictPanel({
  conflict,
  busy,
  overwrite,
  acceptSaved,
}: {
  readonly conflict: ParagraphConflict;
  readonly busy: boolean;
  readonly overwrite: () => void;
  readonly acceptSaved: () => void;
}): JSX.Element {
  const time = conflict.savedAt;
  return (
    <aside className="paragraph-conflict">
      <Alert>{COPY.conflict}</Alert>
      <h3 className="section-heading">{COPY.savedText}</h3>
      <p className="text-muted text-sm">
        {COPY.savedBy(conflict.savedBy ?? COPY.unknownWriter)}
        <time dateTime={time.toISOString()}>
          {time.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
        </time>
      </p>
      <p className="paragraph-conflict-prose">
        {conflict.latest === undefined && COPY.paragraphRemoved}
        {conflict.latest !== undefined && paragraphText(conflict.latest)}
      </p>
      <div className="paragraph-conflict-actions">
        <Button disabled={busy} onClick={overwrite}>
          {COPY.saveAnyway}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={acceptSaved}>
          {COPY.acceptNewerText}
        </Button>
      </div>
    </aside>
  );
}

function ParagraphEditor({
  address,
  title,
  target,
  view,
}: {
  readonly address: EssayAddress;
  readonly title: string;
  readonly target: ParagraphTarget;
  readonly view: ParagraphEditorView;
}): JSX.Element {
  const router = useRouter();
  const back = essayPath(address);
  const [saved, setSaved] = useState(view.current);
  const [draft, setDraft] = useState(view.current?.text ?? "");
  const [context, setContext] = useState<ContextMode | undefined>(undefined);
  const [sheet, setSheet] = useState(false);
  const [conflict, setConflict] = useState<ParagraphConflict | undefined>(
    undefined,
  );
  const [leaving, setLeaving] = useState<LeaveTarget | undefined>(undefined);
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const [busy, startSave] = useTransition();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const clickedRef = useRef<HTMLElement | null>(null);
  const bypassRef = useRef(false);
  const intentRef = useRef<SaveIntent>({});
  const hydrated = useHydrated();
  const dirty = draft !== (saved?.text ?? "");
  useParagraphViewport();

  const askToLeave = useCallback((destination: LeaveTarget): void => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      clickedRef.current = active;
    }
    setLeaving(destination);
  }, []);
  useDraftNavigation(dirty, bypassRef, askToLeave);

  const { paragraphs, index, current } = view;
  let previous: ParagraphView | undefined;
  if (index > 0) {
    previous = paragraphs.at(index - 1);
  }
  let afterIndex = index;
  if (current !== undefined) {
    afterIndex += 1;
  }
  const next = paragraphs.at(afterIndex);
  let mode = context ?? "none";
  if (context === undefined && hydrated) {
    mode = readContext();
  }

  const go = useCallback(
    (destination: LeaveTarget): void => {
      bypassRef.current = true;
      if (destination.kind === "history") {
        globalThis.history.go(destination.delta);
      } else {
        router.push(destination.href);
      }
    },
    [router],
  );

  const open = useCallback(
    (id: NodeId): void => {
      go({ kind: "route", href: paragraphPath(address, { id }) });
    },
    [address, go],
  );

  const save = useCallback(
    (request: SaveIntent = {}, version = saved?.version): void => {
      if (busy) {
        return;
      }
      intentRef.current = request;
      setLeaving(undefined);
      setProblem("");
      setStatus("");
      startSave(async () => {
        let result: Awaited<ReturnType<typeof saveParagraphAction>>;
        try {
          const prose = { text: draft, join: request.join };
          let change: ParagraphWrite;
          if ("id" in target) {
            if (version === undefined) {
              setProblem(COPY.unavailable);
              return;
            }
            change = { ...prose, id: target.id, version };
          } else {
            change = { ...prose, after: target.after };
          }
          result = await saveParagraphAction({ ...address, change });
        } catch {
          setProblem(COPY.failed);
          return;
        }
        if (result.kind === "conflict") {
          setConflict(result);
          return;
        }
        if (result.kind !== "saved") {
          let message: string = COPY.unavailable;
          if (result.kind === "invalid") {
            message = COPY.paragraphLength;
          }
          setProblem(message);
          return;
        }

        setConflict(undefined);
        setSaved(result.current);
        setDraft(result.current?.text ?? "");
        setStatus(COPY.paragraphSaved);
        const { destination } = request;
        if (destination?.kind === "previous" || destination?.kind === "next") {
          let id = result.next;
          if (destination.kind === "previous") {
            id = result.previous;
          }
          if (id !== undefined) {
            open(id);
            return;
          }
        } else if (
          destination?.kind === "route" ||
          destination?.kind === "history"
        ) {
          go(destination);
          return;
        }
        if (result.current === undefined) {
          bypassRef.current = true;
          router.replace(back);
        } else if (saved?.id === result.current.id) {
          fieldRef.current?.focus();
        } else {
          bypassRef.current = true;
          router.replace(paragraphPath(address, { id: result.current.id }));
        }
      });
    },
    [address, back, busy, draft, go, open, router, saved, target],
  );

  const move = useCallback(
    (
      direction: "previous" | "next",
      paragraph: ParagraphView | undefined,
    ): void => {
      if (paragraph !== undefined) {
        if (dirty || conflict !== undefined) {
          save({ destination: { kind: direction } });
        } else {
          open(paragraph.id);
        }
      }
    },
    [conflict, dirty, open, save],
  );

  const openContext = useCallback(
    (paragraph: ParagraphView): void => {
      if (dirty || conflict !== undefined) {
        save({
          destination: {
            kind: "route",
            href: paragraphPath(address, { id: paragraph.id }),
          },
        });
      } else {
        open(paragraph.id);
      }
    },
    [address, conflict, dirty, open, save],
  );

  const acceptSaved = useCallback((): void => {
    if (conflict === undefined) {
      return;
    }
    if (conflict.latest === undefined) {
      bypassRef.current = true;
      router.replace(back);
      return;
    }
    setSaved(conflict.latest);
    setDraft(conflict.latest.text);
    setConflict(undefined);
    setProblem("");
    router.refresh();
    fieldRef.current?.focus();
  }, [back, conflict, router]);

  const edit = useCallback((text: string): void => {
    bypassRef.current = false;
    setDraft(text);
  }, []);
  const saveHere = useCallback((): void => save(), [save]);
  const join = useCallback((): void => save({ join: true }), [save]);
  const overwrite = useCallback((): void => {
    if (conflict !== undefined) {
      save(intentRef.current, conflict.version);
    }
  }, [conflict, save]);
  const movePrevious = useCallback(
    (): void => move("previous", previous),
    [move, previous],
  );
  const moveNext = useCallback((): void => move("next", next), [move, next]);
  const selectContext = useCallback((choice: ContextMode): void => {
    setContext(choice);
    rememberContext(choice);
    setSheet(false);
  }, []);
  const dismissLeave = useCallback((shown: boolean): void => {
    if (!shown) {
      setLeaving(undefined);
    }
  }, []);
  const restoreFocus = useCallback((event: Event): void => {
    event.preventDefault();
    (clickedRef.current ?? fieldRef.current)?.focus();
  }, []);
  const saveAndLeave = useCallback(
    (): void => save({ destination: leaving }),
    [leaving, save],
  );
  const discardAndLeave = useCallback((): void => {
    if (leaving !== undefined) {
      setLeaving(undefined);
      go(leaving);
    }
  }, [go, leaving]);

  let before: readonly ParagraphView[] = [];
  let after: readonly ParagraphView[] = [];
  if (mode === "all") {
    before = paragraphs.slice(0, index);
    after = paragraphs.slice(afterIndex);
  } else {
    if ((mode === "before" || mode === "both") && previous !== undefined) {
      before = [previous];
    }
    if ((mode === "after" || mode === "both") && next !== undefined) {
      after = [next];
    }
  }
  let beforeLabel: string | undefined = COPY.contextModes.before;
  let afterLabel: string | undefined = COPY.contextModes.after;
  if (mode === "all") {
    beforeLabel = undefined;
    afterLabel = undefined;
  }
  const canSave =
    !busy && (dirty || saved === undefined) && conflict === undefined;
  const total = paragraphs.length + Number(current === undefined);
  return (
    <div className="page-workspace quest-folio paragraph-editor list-page">
      <header className="paragraph-editor-head">
        <Link
          className="list-page-back"
          href={back}
          aria-label={COPY.backToEssay(title)}
        >
          <Icon name="chevron-left" />
          <span className="list-page-back-name">{title}</span>
        </Link>
        <div className="paragraph-editor-place">
          <span>{COPY.paragraphPlace(index + 1, total)}</span>
          <Button disabled={!canSave} onClick={saveHere}>
            {COPY.save}
          </Button>
        </div>
      </header>
      <h2 className="section-heading paragraph-section">
        {view.section ?? COPY.root}
      </h2>
      {before.map((paragraph) => (
        <ContextParagraph
          key={paragraph.id}
          paragraph={paragraph}
          position={beforeLabel}
          busy={busy}
          open={openContext}
        />
      ))}
      <div className="paragraph-drafts" data-conflict={conflict !== undefined}>
        <ParagraphField
          fieldRef={fieldRef}
          saved={saved}
          draft={draft}
          busy={busy}
          onText={edit}
        />
        {conflict !== undefined && (
          <ConflictPanel
            conflict={conflict}
            busy={busy}
            overwrite={overwrite}
            acceptSaved={acceptSaved}
          />
        )}
      </div>
      {after.map((paragraph) => (
        <ContextParagraph
          key={paragraph.id}
          paragraph={paragraph}
          position={afterLabel}
          busy={busy}
          open={openContext}
        />
      ))}
      {problem !== "" && <Alert>{problem}</Alert>}
      <FormStatus>{status}</FormStatus>
      <fieldset className="essay-dock paragraph-dock">
        <legend className="sr-only">{COPY.paragraphDock}</legend>
        <Button
          variant="secondary"
          disabled={busy || previous === undefined}
          onClick={movePrevious}
        >
          <Icon name="chevron-left" />
          {COPY.previous}
        </Button>
        <ContextSheet
          trigger={
            <Button variant="secondary" disabled={busy}>
              <Icon name="sidebar" />
              {COPY.context}
            </Button>
          }
          open={sheet}
          onOpenChange={setSheet}
          mode={mode}
          select={selectContext}
        />
        <Button disabled={true}>
          <Icon name="sparkle" />
          {COPY.cite}
        </Button>
        <Button
          variant="secondary"
          disabled={busy || next === undefined}
          onClick={moveNext}
        >
          <Icon name="chevron-right" />
          {COPY.next}
        </Button>
      </fieldset>
      {view.canJoin === true && (
        <Button
          className="paragraph-join"
          variant="quiet"
          disabled={busy || conflict !== undefined}
          onClick={join}
        >
          {COPY.join}
        </Button>
      )}
      {leaving !== undefined && (
        <FormDialog
          title={COPY.unsaved}
          closeLabel={COPY.keepWriting}
          trigger={null}
          open={true}
          onOpenChange={dismissLeave}
          onCloseAutoFocus={restoreFocus}
        >
          <div className="paragraph-conflict-actions">
            <Button disabled={busy} onClick={saveAndLeave}>
              {COPY.saveAndLeave}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={discardAndLeave}
            >
              {COPY.discard}
            </Button>
          </div>
        </FormDialog>
      )}
    </div>
  );
}

export { ParagraphEditor };
