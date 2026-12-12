"use client";

import type { Route } from "next";
import Link from "next/link";
import {
  type JSX,
  useCallback,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { ListSettings } from "@/components/list-settings.tsx";
import { ScrollEmpty } from "@/components/scroll-heading.tsx";
import {
  ActionsMenu,
  MenuAction,
  MenuLink,
} from "@/components/ui/actions-menu.tsx";
import { BackLink } from "@/components/ui/back-link.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { MoveHandle } from "@/components/ui/reorderable-list.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
import { usePanelLocation } from "@/components/use-panel-location.ts";
import { updatingMessage } from "@/errors/action-error.ts";
import { changeOutlineAction } from "@/essays/essay-actions.ts";
import type {
  EssayAddress,
  EssayOutline,
  OutlineResult,
} from "@/essays/essay-store.ts";
import {
  type Destination,
  NODE_ID,
  type NodeId,
  nodeLabel,
  type OutlineChange,
  type OutlineNode,
  outlineSummary,
  wordCount,
} from "@/essays/outline.ts";
import { paragraphPath } from "@/essays/paragraph.ts";
import type { UserId } from "@/ids.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { EssayDock } from "./essay-dock.tsx";
import { DOCK_ACTION } from "./essay-dock-classes.ts";
import { OutlineDialog } from "./outline-dialog.tsx";
import {
  dropDestination,
  movePreview,
  OUTLINE_PROBLEMS,
  type OutlineDialogMode,
  type OutlineRow,
  outlineRows,
  siblingMove,
} from "./outline-view.ts";

type Reorder = NonNullable<Parameters<typeof MoveHandle>[0]["reorder"]>;

interface Drop {
  readonly row: NodeId | null;
  readonly edge: "before" | "after" | "inside";
  readonly to: Destination;
}

interface OutlineFeedback {
  readonly problem?: string;
  readonly status?: string;
  readonly undo?: Extract<OutlineResult, { kind: "saved" }>["undo"];
}

interface VisitFeedback extends OutlineFeedback {
  readonly visit: { readonly location: string };
}

const OUTLINE_INDENT = [
  "",
  "ms-outline-level-1",
  "ms-outline-level-2",
  "ms-outline-level-3",
  "ms-outline-level-4",
  "ms-outline-level-5",
];
const NO_FOLDS: ReadonlySet<string> = new Set<string>();

function readFolds(key: string): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(NODE_ID.array().safeParse(saved).data ?? []);
  } catch {
    return NO_FOLDS;
  }
}

function saveFolds(key: string, folds: ReadonlySet<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify([...folds]));
  } catch {
    // Folding still works in this tab when browser storage is unavailable.
  }
}

function pointerDrop(
  nodes: readonly OutlineNode[],
  outline: HTMLElement | null,
  x: number,
  y: number,
): Drop | undefined {
  const hit = document.elementFromPoint(x, y);
  if (hit === null || outline?.contains(hit) !== true) {
    return undefined;
  }
  const row = hit.closest<HTMLElement>("[data-outline-node]");
  const { outlineNode } = row?.dataset ?? {};
  const node = nodes.find(({ id }) => id === outlineNode);
  if (row === null || node === undefined) {
    return { row: null, edge: "after", to: { parentId: null } };
  }
  const { top, height } = row.getBoundingClientRect();
  const fraction = (y - top) / height;
  const to = dropDestination(nodes, node, fraction);
  let edge: Drop["edge"] = "after";
  if (to.parentId === node.id) {
    edge = "inside";
  } else if (to.before === node.id) {
    edge = "before";
  }
  return { row: node.id, edge, to };
}

function EssayNode({
  row,
  preview,
  address,
  folded,
  marked,
  busy,
  reorder,
  drop,
  up,
  down,
  toggle,
  move,
  open,
  remove,
}: {
  readonly row: OutlineRow;
  readonly preview: string | undefined;
  readonly address: EssayAddress;
  readonly folded: boolean;
  readonly marked: boolean;
  readonly busy: boolean;
  readonly reorder: Reorder;
  readonly drop: Drop | undefined;
  readonly up: Destination | undefined;
  readonly down: Destination | undefined;
  readonly toggle: (id: NodeId) => void;
  readonly move: (id: NodeId, to: Destination) => void;
  readonly open: (mode: OutlineDialogMode) => void;
  readonly remove: (id: NodeId) => void;
}): JSX.Element {
  const { node, depth, count } = row;
  const label = preview ?? nodeLabel(node);
  const fold = useCallback((): void => {
    toggle(node.id);
  }, [node.id, toggle]);
  const moveUp = useCallback((): void => {
    if (up !== undefined) {
      move(node.id, up);
    }
  }, [move, node.id, up]);
  const moveDown = useCallback((): void => {
    if (down !== undefined) {
      move(node.id, down);
    }
  }, [down, move, node.id]);
  const moveTo = useCallback((): void => {
    open({ kind: "move", node });
  }, [node, open]);
  const rename = useCallback((): void => {
    open({ kind: "rename", node });
  }, [node, open]);
  const unfold = useCallback((): void => {
    if (folded) {
      toggle(node.id);
    }
  }, [folded, node.id, toggle]);
  const addInside = useCallback((): void => {
    open({ kind: "topic", inside: node.id });
  }, [node.id, open]);
  const removeNode = useCallback((): void => {
    remove(node.id);
  }, [node.id, remove]);
  let size = COPY.topicCount(count);
  let sizeLabel = COPY.paragraphs(count);
  let chevron: "chevron-right" | "chevron-down" = "chevron-right";
  if (!folded) {
    chevron = "chevron-down";
  }
  if (node.kind === "paragraph") {
    const words = wordCount(node.content);
    size = words.toLocaleString("en-US");
    sizeLabel = COPY.words(words);
  }
  return (
    <li
      className={`relative flex min-w-0 items-center border-line/35 border-b data-[drop=after]:inset-shadow-outline-after data-[drop=before]:inset-shadow-outline-before data-[drop=inside]:inset-shadow-outline-inside data-[marked=true]:inset-shadow-outline-marked data-[kind=topic]:bg-field/45 data-[marked=true]:bg-primary/10 data-[dragging=true]:opacity-55 ${OUTLINE_INDENT[Math.min(depth, OUTLINE_INDENT.length - 1)] ?? ""}`}
      data-outline-node={node.id}
      data-kind={node.kind}
      data-marked={marked}
      data-dragging={reorder.dragging === node.id}
      data-drop={drop?.edge}
    >
      <MoveHandle
        id={node.id}
        text={label}
        disabled={false}
        reorder={reorder}
      />
      {node.kind === "topic" && (
        <Button
          variant="quiet"
          className="min-w-0 flex-1 justify-start gap-1 px-0 text-start font-heading font-semibold text-base no-underline"
          aria-expanded={!folded}
          onClick={fold}
        >
          <Icon className="shrink-0 text-primary" name={chevron} />
          <span className="wrap-anywhere">{label}</span>
        </Button>
      )}
      {node.kind === "paragraph" && (
        <Link
          className="min-h-(--target-size) min-w-0 flex-1 content-center truncate pe-1 text-sm decoration-line/60 underline-offset-3 hover:underline focus-visible:underline"
          title={label}
          href={paragraphPath(address, { id: node.id })}
        >
          {label}
        </Link>
      )}
      <span className="shrink-0 ps-1 text-muted text-sm tabular-nums">
        <span aria-hidden={true}>{size}</span>
        <span className="sr-only">{sizeLabel}</span>
      </span>
      {marked === true && <span className="sr-only">{COPY.lastEdited}</span>}
      <ActionsMenu label={COPY.actions(label)} disabled={busy}>
        <MenuAction
          icon="chevron-up"
          disabled={up === undefined}
          onSelect={moveUp}
        >
          {COPY.up}
        </MenuAction>
        <MenuAction
          icon="chevron-down"
          disabled={down === undefined}
          onSelect={moveDown}
        >
          {COPY.down}
        </MenuAction>
        <MenuAction icon="chevron-right" onSelect={moveTo}>
          {COPY.moveTo}
        </MenuAction>
        {node.kind === "topic" && (
          <>
            <MenuAction icon="pencil" onSelect={rename}>
              {COPY.rename}
            </MenuAction>
            <MenuLink
              icon="list-essay"
              href={paragraphPath(address, { inside: node.id })}
              onSelect={unfold}
            >
              {COPY.insertParagraphInside}
            </MenuLink>
            <MenuAction icon="topic" onSelect={addInside}>
              {COPY.insertTopicInside}
            </MenuAction>
          </>
        )}
        <MenuLink
          icon="list-essay"
          href={paragraphPath(address, { after: node.id })}
        >
          {COPY.insertAfter}
        </MenuLink>
        <MenuAction icon="trash" onSelect={removeNode}>
          {COPY.remove}
        </MenuAction>
      </ActionsMenu>
    </li>
  );
}

function EssayPage({
  address,
  viewer,
  quest,
  back,
  title,
  outline,
}: {
  readonly address: EssayAddress;
  readonly viewer: UserId;
  readonly quest: string;
  readonly back: Route;
  readonly title: string;
  readonly outline: EssayOutline;
}): JSX.Element {
  const [nodes, preview] = useOptimistic(
    outline.nodes,
    (current, change: { id: NodeId; to: Destination }) =>
      movePreview(current, change.id, change.to),
  );
  const [busy, startChange] = useTransition();
  const [mode, setMode] = useState<OutlineDialogMode>();
  const location = usePanelLocation();
  const [feedback, setFeedback] = useState<VisitFeedback>(() => ({
    visit: { location },
  }));
  const { visit, problem = "", status = "", undo } = feedback;
  if (visit.location !== location) {
    setFeedback({ visit: { location } });
  }
  useLayoutEffect(() => {
    return (): void => {
      // Next can hide the essay and restore it before it renders another URL.
      setFeedback((previous) => ({
        visit: { location: previous.visit.location },
      }));
    };
  }, []);
  const [folds, setFolds] = useState<ReadonlySet<string> | undefined>(
    undefined,
  );
  const hydrated = useHydrated();
  const [dragging, setDragging] = useState<NodeId>();
  const [drop, setDrop] = useState<Drop>();
  const foldedKey = `essay-folds:${viewer}:${address.essayId}`;
  const outlineRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const topicRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const focusHandleRef = useRef<NodeId | undefined>(undefined);
  const pointerRef = useRef<{ id: NodeId; drop?: Drop } | undefined>(undefined);

  let folded = folds ?? NO_FOLDS;
  if (folds === undefined && hydrated) {
    folded = readFolds(foldedKey);
  }
  useLayoutEffect(() => {
    if (mode !== undefined || focusHandleRef.current === undefined) {
      return;
    }
    const row = outlineRef.current?.querySelector(
      `[data-outline-node="${focusHandleRef.current}"]`,
    );
    const handle = row?.querySelector<HTMLButtonElement>(
      "[data-reorder-handle]",
    );
    handle?.focus();
    if (!busy) {
      focusHandleRef.current = undefined;
    }
  });
  useLayoutEffect(() => {
    if (undo !== undefined && !busy) {
      undoRef.current?.focus();
    }
  }, [busy, undo]);

  const toggle = useCallback(
    (id: NodeId): void => {
      const next = new Set(folded);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      setFolds(next);
      saveFolds(foldedKey, next);
    },
    [folded, foldedKey],
  );

  const open = useCallback((dialog: OutlineDialogMode): void => {
    const active = document.activeElement;
    returnFocusRef.current = null;
    if (active instanceof HTMLElement) {
      returnFocusRef.current = active;
    }
    setFeedback((previous) => ({ ...previous, problem: "" }));
    setMode(dialog);
  }, []);

  const report = useCallback(
    (next: OutlineFeedback): void => {
      setFeedback((previous) => {
        // An action can finish after the writer leaves and returns.
        if (previous.visit !== visit) {
          return previous;
        }
        return { ...next, visit };
      });
    },
    [visit],
  );

  const submit = useCallback(
    (change: OutlineChange): void => {
      if (busy) {
        return;
      }
      report({});
      startChange(async () => {
        if (change.kind === "move") {
          focusHandleRef.current = change.id;
          // Reveal the destination during the move. Persist it only on success.
          setFolds(foldsShowing(folded, nodes, change.to.parentId));
          preview(change);
        }
        let result: Awaited<ReturnType<typeof changeOutlineAction>>;
        try {
          result = await changeOutlineAction({ ...address, change });
        } catch (error) {
          setFolds(folded);
          report({ problem: updatingMessage(error) ?? COPY.failed });
          return;
        }
        if (result.kind !== "saved") {
          setFolds(folded);
          report({ problem: OUTLINE_PROBLEMS[result.kind] });
          return;
        }
        if (change.kind === "move") {
          saveFolds(foldedKey, foldsShowing(folded, nodes, change.to.parentId));
          report({ status: COPY.moved });
        } else if (change.kind === "add" && change.inside !== undefined) {
          // Unfold the topic so its new topic shows.
          const opened = foldsShowing(folded, nodes, change.inside);
          setFolds(opened);
          saveFolds(foldedKey, opened);
        } else if (change.kind === "remove") {
          report({ undo: result.undo, status: COPY.removed });
        } else if (change.kind === "undo") {
          focusHandleRef.current = change.id;
          report({ status: COPY.restored });
        }
        setMode(undefined);
      });
    },
    [address, busy, folded, foldedKey, nodes, preview, report],
  );

  const move = useCallback(
    (id: NodeId, to: Destination): void => {
      submit({ kind: "move", id, to });
    },
    [submit],
  );
  const remove = useCallback(
    (id: NodeId): void => {
      submit({ kind: "remove", id });
    },
    [submit],
  );
  const restore = useCallback((): void => {
    if (undo !== undefined) {
      submit({ kind: "undo", ...undo });
    }
  }, [submit, undo]);

  function cancel(): void {
    pointerRef.current = undefined;
    setDragging(undefined);
    setDrop(undefined);
  }

  const reorder: Reorder = {
    dragging,
    before: undefined,
    start: (raw: string): void => {
      const id = NODE_ID.safeParse(raw).data;
      if (id !== undefined && !busy) {
        pointerRef.current = { id };
        setDragging(id);
      }
    },
    move: (x: number, y: number): void => {
      if (pointerRef.current !== undefined) {
        const target = pointerDrop(nodes, outlineRef.current, x, y);
        pointerRef.current = {
          id: pointerRef.current.id,
          ...(target !== undefined && { drop: target }),
        };
        setDrop(target);
      }
    },
    drop: (): void => {
      const active = pointerRef.current;
      cancel();
      if (active?.drop !== undefined) {
        move(active.id, active.drop.to);
      }
    },
    cancel,
    keyboard: (id: string, direction: "up" | "down"): void => {
      const node = nodes.find((each) => each.id === id);
      if (node !== undefined) {
        const to = siblingMove(nodes, node, direction);
        if (to !== undefined) {
          move(node.id, to);
        }
      }
    },
  };

  const summary = outlineSummary(nodes);
  let after = outline.lastEdited;
  if (!nodes.some(({ id }) => id === after)) {
    after = undefined;
  }
  const first = nodes.find(({ kind }) => kind === "paragraph");
  let writeTo = paragraphPath(address, {});
  if (first !== undefined) {
    writeTo = paragraphPath(address, { id: after ?? first.id });
  }
  const addTopic = useCallback((): void => {
    open({ kind: "topic" });
  }, [open]);
  const closeDialog = useCallback((): void => {
    setMode(undefined);
  }, []);
  const restoreDialogFocus = useCallback((event: Event): void => {
    event.preventDefault();
    if (focusHandleRef.current === undefined) {
      const target = returnFocusRef.current;
      if (target?.isConnected === true) {
        target.focus();
      } else {
        topicRef.current?.focus();
      }
    }
  }, []);
  return (
    <PageWorkspace
      inset="quest"
      flow="flex flex-col gap-4"
      className="list-page"
    >
      <header className="flex min-w-0 flex-col">
        <div className="flex items-start justify-between gap-2">
          <BackLink href={back} aria-label={COPY.back(quest)}>
            {quest}
          </BackLink>
          <ListSettings essay={address} title={title} />
        </div>
        <Heading size="folio">{title}</Heading>
        <p className="text-muted">
          {COPY.summary(summary.words, summary.paragraphs)}
        </p>
      </header>
      {nodes.length === 0 && <ScrollEmpty>{COPY.empty}</ScrollEmpty>}
      <div
        className="min-w-0 pb-3 data-[root-drop=true]:inset-shadow-outline-after"
        ref={outlineRef}
        data-root-drop={drop?.row === null}
      >
        <ul aria-label={COPY.outline}>
          {outlineRows(nodes, folded).map((row) => {
            let rowDrop: Drop | undefined;
            if (drop?.row === row.node.id && dragging !== row.node.id) {
              rowDrop = drop;
            }
            return (
              <EssayNode
                key={row.node.id}
                row={row}
                preview={outline.previews?.[row.node.id]}
                address={address}
                busy={busy}
                folded={folded.has(row.node.id)}
                marked={row.node.id === after}
                reorder={reorder}
                drop={rowDrop}
                up={siblingMove(nodes, row.node, "up")}
                down={siblingMove(nodes, row.node, "down")}
                toggle={toggle}
                move={move}
                open={open}
                remove={remove}
              />
            );
          })}
        </ul>
      </div>
      {problem !== "" && mode === undefined && <Alert>{problem}</Alert>}
      <FormStatus
        actions={
          undo !== undefined && (
            <Button
              ref={undoRef}
              variant="secondary"
              disabled={busy}
              onClick={restore}
            >
              {COPY.undo}
            </Button>
          )
        }
      >
        {status}
      </FormStatus>
      <EssayDock label={COPY.dock}>
        <Button asChild={true} className={DOCK_ACTION}>
          <Link href={writeTo}>
            <Icon name="pencil" />
            {COPY.write}
          </Link>
        </Button>
        <Button asChild={true} className={DOCK_ACTION} variant="quiet">
          <Link href={paragraphPath(address, {})}>
            <Icon name="list-essay" />
            {COPY.paragraph}
          </Link>
        </Button>
        <Button
          ref={topicRef}
          className={DOCK_ACTION}
          variant="secondary"
          disabled={busy}
          onClick={addTopic}
        >
          <Icon name="topic" />
          {COPY.topic}
        </Button>
      </EssayDock>
      {mode !== undefined && (
        <OutlineDialog
          mode={mode}
          nodes={nodes}
          busy={busy}
          problem={problem}
          submit={submit}
          close={closeDialog}
          restoreFocus={restoreDialogFocus}
        />
      )}
    </PageWorkspace>
  );
}

// The folds with a topic and every topic around it open.
function foldsShowing(
  folded: ReadonlySet<string>,
  nodes: readonly OutlineNode[],
  parentId: NodeId | null,
): ReadonlySet<string> {
  const next = new Set(folded);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (
    let parent = parentId;
    parent !== null;
    parent = byId.get(parent)?.parentId ?? null
  ) {
    next.delete(parent);
  }
  return next;
}

export { EssayPage };
