"use client";

import { useRouter } from "next/navigation";
import {
  type JSX,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { BackLink } from "@/components/ui/back-link.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
import { updatingMessage } from "@/errors/action-error.ts";
import {
  type Citation,
  type CitationChange,
  type CitationReference,
  citationMarker,
} from "@/essays/citation.ts";
import {
  changeOutlineAction,
  saveParagraphAction,
} from "@/essays/essay-actions.ts";
import type { EssayAddress } from "@/essays/essay-store.ts";
import type { NodeId, OutlineChange } from "@/essays/outline.ts";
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
import { noteSavedWords } from "@/essays/saved-words.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import {
  CitationDetails,
  CitationPicker,
  CitationSheet,
} from "./citation-sheet.tsx";
import { EssayDock } from "./essay-dock.tsx";
import { DOCK_ACTION } from "./essay-dock-classes.ts";
import { OutlineDialog } from "./outline-dialog.tsx";
import { OUTLINE_PROBLEMS } from "./outline-view.ts";
import { ContextParagraph, ContextSheet } from "./paragraph-context.tsx";
import {
  type ContextMode,
  readContext,
  rememberContext,
} from "./paragraph-context-state.ts";
import { focusParagraph, paragraphCaret } from "./paragraph-dom.ts";
import { ParagraphField } from "./paragraph-field.tsx";
import {
  type LeaveTarget,
  useDraftNavigation,
  useParagraphViewport,
} from "./paragraph-navigation.ts";

type CitationSheetMode =
  | { readonly kind: "picker"; readonly marker?: string }
  | { readonly kind: "details"; readonly marker: string };

interface CitationDraft {
  readonly citation: Citation;
  readonly change: CitationChange;
}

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
    <aside className="wrap-anywhere grid min-w-0 content-start gap-2 rounded-control border border-line bg-background p-3">
      <Alert>{COPY.conflict}</Alert>
      <Heading as="h3">{COPY.savedText}</Heading>
      <p className="text-muted text-sm">
        {COPY.savedBy(conflict.savedBy ?? COPY.unknownWriter)}
        <time dateTime={time.toISOString()}>
          {time.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
        </time>
      </p>
      <p className="whitespace-pre-wrap font-heading text-lg">
        {conflict.latest === undefined && COPY.paragraphRemoved}
        {conflict.latest !== undefined && paragraphText(conflict.latest)}
      </p>
      <div className="flex flex-wrap gap-2">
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
  const [citationDrafts, setCitationDrafts] = useState<
    ReadonlyMap<string, CitationDraft>
  >(() => new Map());
  const [citationSheet, setCitationSheet] = useState<
    CitationSheetMode | undefined
  >(undefined);
  const [context, setContext] = useState<ContextMode | undefined>(undefined);
  const [sheet, setSheet] = useState(false);
  const [conflict, setConflict] = useState<ParagraphConflict | undefined>(
    undefined,
  );
  const [leaving, setLeaving] = useState<LeaveTarget | undefined>(undefined);
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const [moving, setMoving] = useState(false);
  const [moveProblem, setMoveProblem] = useState("");
  const [busy, startSave] = useTransition();
  const moveRef = useRef<HTMLButtonElement>(null);
  // The Move button is disabled until the move ends, so focus returns then.
  const refocusMoveRef = useRef(false);
  useEffect(() => {
    if (!busy && refocusMoveRef.current) {
      refocusMoveRef.current = false;
      moveRef.current?.focus();
    }
  }, [busy]);
  const fieldRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<number | null>(null);
  const citationReturnRef = useRef<HTMLElement | null>(null);
  const focusAtRef = useRef<number | null>(null);
  const clickedRef = useRef<HTMLElement | null>(null);
  const bypassRef = useRef(false);
  const intentRef = useRef<SaveIntent>({});
  const hydrated = useHydrated();
  const citationChanges = [...citationDrafts]
    .filter(([marker]) => draft.includes(marker))
    .map(([, { change }]) => change);
  const citations = new Map<string, Citation>([
    ...(saved?.citations ?? []).map((citation): [string, Citation] => [
      citationMarker(citation.id),
      citation,
    ]),
    ...Array.from(
      citationDrafts,
      ([marker, { citation }]): [string, Citation] => [marker, citation],
    ),
  ]);
  const dirty = draft !== (saved?.text ?? "") || citationChanges.length > 0;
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
          const prose = {
            text: draft,
            join: request.join,
            citations: citationChanges,
          };
          let change: ParagraphWrite;
          if ("id" in target) {
            if (version === undefined) {
              setProblem(COPY.unavailable);
              return;
            }
            change = { ...prose, id: target.id, version };
          } else {
            change = { ...prose, after: target.after, inside: target.inside };
          }
          result = await saveParagraphAction({ ...address, change });
        } catch (error) {
          setProblem(updatingMessage(error) ?? COPY.failed);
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
          } else if (result.kind === "reference-unavailable") {
            message = COPY.referenceUnavailable;
          }
          setProblem(message);
          return;
        }

        setConflict(undefined);
        setSaved(result.current);
        setCitationDrafts(new Map());
        setDraft(result.current?.text ?? "");
        setStatus(COPY.paragraphSaved);
        noteSavedWords();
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
    [
      address,
      back,
      busy,
      citationChanges,
      draft,
      go,
      open,
      router,
      saved,
      target,
    ],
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

  const openMove = useCallback((): void => {
    setMoveProblem("");
    setMoving(true);
  }, []);
  const closeMove = useCallback((): void => {
    setMoving(false);
  }, []);
  const restoreMoveFocus = useCallback((event: Event): void => {
    event.preventDefault();
    moveRef.current?.focus();
  }, []);
  // Moving keeps the draft: the refreshed view brings the new topic and
  // place, and any unsaved text stays in the field.
  const submitMove = useCallback(
    (change: OutlineChange): void => {
      if (busy) {
        return;
      }
      setMoveProblem("");
      setStatus("");
      startSave(async () => {
        let result: Awaited<ReturnType<typeof changeOutlineAction>>;
        try {
          result = await changeOutlineAction({ ...address, change });
        } catch (error) {
          setMoveProblem(updatingMessage(error) ?? COPY.failed);
          return;
        }
        if (result.kind !== "saved") {
          setMoveProblem(OUTLINE_PROBLEMS[result.kind]);
          return;
        }
        refocusMoveRef.current = true;
        setMoving(false);
        setStatus(COPY.moved);
        router.refresh();
      });
    },
    [address, busy, router],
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
    setCitationDrafts(new Map());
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
  const rememberCaret = useCallback((offset: number): void => {
    caretRef.current = offset;
  }, []);
  const openPicker = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>): void => {
      const field = fieldRef.current;
      if (field !== null && document.activeElement === field) {
        caretRef.current = paragraphCaret(field);
      }
      citationReturnRef.current = event.currentTarget;
      setCitationSheet({ kind: "picker" });
    },
    [],
  );
  const openCitation = useCallback(
    (marker: string, chip: HTMLButtonElement): void => {
      citationReturnRef.current = chip;
      setCitationSheet({ kind: "details", marker });
    },
    [],
  );
  const closeCitation = useCallback((shown: boolean): void => {
    if (!shown) {
      setCitationSheet(undefined);
    }
  }, []);
  const restoreCitationFocus = useCallback((event: Event): void => {
    event.preventDefault();
    const field = fieldRef.current;
    const offset = focusAtRef.current;
    focusAtRef.current = null;
    if (field !== null && offset !== null) {
      focusParagraph(field, offset);
    } else {
      citationReturnRef.current?.focus();
    }
  }, []);
  const selectReference = useCallback(
    (reference: CitationReference): void => {
      if (reference.defaultText === null || citationSheet?.kind !== "picker") {
        return;
      }
      const id = crypto.randomUUID();
      const marker = citationMarker(id);
      const old = citationSheet.marker;
      let start = Math.min(caretRef.current ?? draft.length, draft.length);
      let end = start;
      if (old !== undefined) {
        start = draft.indexOf(old);
        if (start < 0) {
          return;
        }
        end = start + old.length;
      }
      const citation: Citation = {
        id,
        referenceId: reference.id,
        entry: reference.entry,
        href: reference.href,
        defaultText: reference.defaultText,
        text: reference.defaultText,
        ownText: null,
      };
      setCitationDrafts((pendingCitations) =>
        new Map(pendingCitations).set(marker, {
          citation,
          change: { id, referenceId: reference.id, ownText: null },
        }),
      );
      focusAtRef.current = start + marker.length;
      edit(draft.slice(0, start) + marker + draft.slice(end));
      setCitationSheet(undefined);
    },
    [citationSheet, draft, edit],
  );
  const activeMarker = citationSheet?.marker;
  const activeCitation = citations.get(activeMarker ?? "");
  const editCitation = useCallback(
    (ownText: string | null): void => {
      if (activeMarker === undefined) {
        return;
      }
      const original = saved?.citations.find(
        ({ id }) => citationMarker(id) === activeMarker,
      );
      setCitationDrafts((pendingCitations) => {
        const pending = pendingCitations.get(activeMarker);
        const currentCitation = pending?.citation ?? original;
        const updated = new Map(pendingCitations);
        if (original?.ownText === ownText) {
          updated.delete(activeMarker);
        } else if (currentCitation !== undefined) {
          const citation = {
            ...currentCitation,
            ownText,
            text: ownText ?? currentCitation.defaultText,
          };
          updated.set(activeMarker, {
            citation,
            change: { ...pending?.change, id: citation.id, ownText },
          });
        }
        return updated;
      });
      setCitationSheet(undefined);
    },
    [activeMarker, saved],
  );
  const removeCitation = useCallback((): void => {
    if (activeMarker !== undefined) {
      focusAtRef.current = draft.indexOf(activeMarker);
      edit(draft.replace(activeMarker, ""));
      setCitationSheet(undefined);
    }
  }, [activeMarker, draft, edit]);
  const replaceCitation = useCallback((): void => {
    if (activeMarker !== undefined) {
      setCitationSheet({ kind: "picker", marker: activeMarker });
    }
  }, [activeMarker]);
  const saveHere = useCallback((): void => {
    save();
  }, [save]);
  const join = useCallback((): void => {
    save({ join: true });
  }, [save]);
  const overwrite = useCallback((): void => {
    if (conflict !== undefined) {
      save(intentRef.current, conflict.version);
    }
  }, [conflict, save]);
  const movePrevious = useCallback((): void => {
    move("previous", previous);
  }, [move, previous]);
  const moveNext = useCallback((): void => {
    move("next", next);
  }, [move, next]);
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
  const saveAndLeave = useCallback((): void => {
    save({ destination: leaving });
  }, [leaving, save]);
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
    <PageWorkspace
      inset="quest-without-bottom"
      flow="grid gap-3"
      className="list-page pb-paragraph-bottom sm:pb-0"
    >
      <header className="flex min-w-0 items-center justify-between gap-2">
        <BackLink
          className="min-w-0"
          href={back}
          aria-label={COPY.backToEssay(title)}
        >
          {title}
        </BackLink>
        <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 whitespace-nowrap font-heading text-muted tabular-nums">
          <span>{COPY.paragraphPlace(index + 1, total)}</span>
          <Button disabled={!canSave} onClick={saveHere}>
            {COPY.save}
          </Button>
        </div>
      </header>
      <div className="flex items-center justify-between gap-2">
        <Heading className="wrap-anywhere">{view.topic ?? COPY.root}</Heading>
        {current !== undefined && (
          <Button
            ref={moveRef}
            variant="quiet"
            disabled={busy}
            onClick={openMove}
          >
            <Icon name="topic" />
            {COPY.moveTo}
          </Button>
        )}
      </div>
      {before.map((paragraph) => (
        <ContextParagraph
          key={paragraph.id}
          paragraph={paragraph}
          position={beforeLabel}
          busy={busy}
          open={openContext}
        />
      ))}
      <div
        className="grid min-w-0 gap-3 lg:[&[data-conflict=true]]:grid-cols-2"
        data-conflict={conflict !== undefined}
      >
        <ParagraphField
          fieldRef={fieldRef}
          onCaret={rememberCaret}
          citations={[...citations.values()]}
          selectedMarker={activeMarker}
          draft={draft}
          busy={busy || !hydrated}
          onText={edit}
          onCitation={openCitation}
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
      <EssayDock label={COPY.paragraphDock} paragraph={true}>
        <Button
          className={DOCK_ACTION}
          variant="secondary"
          disabled={busy || previous === undefined}
          onClick={movePrevious}
        >
          <Icon name="chevron-left" />
          {COPY.previous}
        </Button>
        <ContextSheet
          trigger={
            <Button className={DOCK_ACTION} variant="secondary" disabled={busy}>
              <Icon name="sidebar" />
              {COPY.context}
            </Button>
          }
          open={sheet}
          onOpenChange={setSheet}
          mode={mode}
          select={selectContext}
        />
        <Button className={DOCK_ACTION} disabled={busy} onClick={openPicker}>
          <Icon name="sparkle" />
          {COPY.cite}
        </Button>
        <Button
          className={DOCK_ACTION}
          variant="secondary"
          disabled={busy || next === undefined}
          onClick={moveNext}
        >
          <Icon name="chevron-right" />
          {COPY.next}
        </Button>
      </EssayDock>
      {view.canJoin === true && (
        <Button
          className="justify-self-start px-0 text-start"
          variant="quiet"
          disabled={busy || conflict !== undefined}
          onClick={join}
        >
          {COPY.join}
        </Button>
      )}
      {citationSheet !== undefined && (
        <CitationSheet
          picker={citationSheet.kind === "picker"}
          close={closeCitation}
          restoreFocus={restoreCitationFocus}
        >
          {citationSheet.kind === "picker" && (
            <CitationPicker
              collections={view.collections}
              choose={selectReference}
            />
          )}
          {citationSheet.kind === "details" && activeCitation !== undefined && (
            <CitationDetails
              citation={activeCitation}
              done={editCitation}
              remove={removeCitation}
              replace={replaceCitation}
            />
          )}
        </CitationSheet>
      )}
      {moving === true && current !== undefined && (
        <OutlineDialog
          mode={{
            kind: "move",
            node: {
              id: current.id,
              kind: "paragraph",
              parentId: view.topicId,
              content: current.text,
            },
          }}
          nodes={view.topics}
          busy={busy}
          problem={moveProblem}
          submit={submitMove}
          close={closeMove}
          restoreFocus={restoreMoveFocus}
        />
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
          <div className="flex flex-wrap gap-2">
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
    </PageWorkspace>
  );
}

export { ParagraphEditor };
