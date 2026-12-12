"use client";

import type { Route } from "next";
import Link from "next/link";
import {
  type JSX,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { ScrollEmpty } from "@/components/scroll-heading.tsx";
import { ScrollSettings } from "@/components/scroll-settings.tsx";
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
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/components/ui/placement.tsx";
import type { TreeEdge } from "@/components/ui/placement-types.ts";
import { Heading } from "@/components/ui/typography.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
import {
  type QuestActionResult,
  useQuestAction,
} from "@/components/use-quest-action.ts";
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

type SavedOutline = Extract<OutlineResult, { kind: "saved" }>;

const OUTLINE_STATUS: Readonly<
  Record<OutlineChange["kind"], string | undefined>
> = {
  move: COPY.moved,
  remove: COPY.removed,
  undo: COPY.restored,
  add: undefined,
  rename: undefined,
};

async function editOutline(
  request: EssayAddress & { readonly change: OutlineChange },
): Promise<QuestActionResult<SavedOutline>> {
  const result = await changeOutlineAction(request);
  if (result.kind === "saved") {
    return result;
  }
  return { kind: "problem", text: OUTLINE_PROBLEMS[result.kind] };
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

function readFolds(key: string, hydrated: boolean): ReadonlySet<string> {
  if (!hydrated) {
    return NO_FOLDS;
  }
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

function EssayNode({
  row,
  preview,
  address,
  folded,
  marked,
  busy,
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
    <ReorderableItem
      id={node.id}
      className={`relative flex min-w-0 items-center border-line/35 border-b data-[drop=after]:inset-shadow-outline-after data-[drop=before]:inset-shadow-outline-before data-[drop=inside]:inset-shadow-outline-inside data-[marked=true]:inset-shadow-outline-marked data-[kind=topic]:bg-field/45 data-[marked=true]:bg-primary/10 ${OUTLINE_INDENT[Math.min(depth, OUTLINE_INDENT.length - 1)] ?? ""}`}
      data-outline-node={node.id}
      data-reorder-branch={node.kind === "topic"}
      data-kind={node.kind}
      data-marked={marked}
    >
      <ReorderHandle id={node.id} text={label} />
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
    </ReorderableItem>
  );
}

function OutlineHeading({
  address,
  back,
  quest,
  title,
  nodes,
}: {
  readonly address: EssayAddress;
  readonly back: Route;
  readonly quest: string;
  readonly title: string;
  readonly nodes: readonly OutlineNode[];
}): JSX.Element {
  const summary = outlineSummary(nodes);
  return (
    <header className="flex min-w-0 flex-col">
      <div className="flex items-start justify-between gap-2">
        <BackLink href={back} aria-label={COPY.back(quest)}>
          {quest}
        </BackLink>
        <ScrollSettings essay={address} title={title} />
      </div>
      <Heading size="folio">{title}</Heading>
      <p className="text-muted">
        {COPY.summary(summary.words, summary.paragraphs)}
      </p>
    </header>
  );
}

function OutlineDock({
  address,
  nodes,
  after,
  topicRef,
  busy,
  addTopic,
}: {
  readonly address: EssayAddress;
  readonly nodes: readonly OutlineNode[];
  readonly after: NodeId | undefined;
  readonly topicRef: RefObject<HTMLButtonElement | null>;
  readonly busy: boolean;
  readonly addTopic: () => void;
}): JSX.Element {
  const first = nodes.find(({ kind }) => kind === "paragraph");
  let writeTo = paragraphPath(address, {});
  if (first !== undefined) {
    writeTo = paragraphPath(address, { id: after ?? first.id });
  }
  return (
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
  const {
    visit,
    busy: pending,
    problem = "",
    status = "",
    savedResult,
    clearProblem,
    start,
  } = useQuestAction(editOutline, COPY.failed);
  const undo = savedResult?.undo;
  const [mode, setMode] = useState<OutlineDialogMode>();
  const [folds, setFolds] = useState<ReadonlySet<string> | undefined>(
    undefined,
  );
  const hydrated = useHydrated();
  const foldedKey = `essay-folds:${viewer}:${address.essayId}`;
  const undoRef = useRef<HTMLButtonElement>(null);
  const topicRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const focusHandleRef = useRef<
    { visit: typeof visit; id: NodeId } | undefined
  >(undefined);

  const savedFolds = folds ?? readFolds(foldedKey, hydrated);
  const [movePreviewState, preview] = useOptimistic<
    { visit: typeof visit; id: NodeId; to: Destination } | undefined
  >(undefined);
  let { nodes } = outline;
  let folded = savedFolds;
  const moving = movePreviewState?.visit === visit;
  if (moving) {
    const { id, to } = movePreviewState;
    folded = foldsShowing(folded, nodes, to.parentId);
    nodes = movePreview(nodes, id, to);
  }
  const busy = pending || moving;
  useLayoutEffect(() => {
    if (undo !== undefined && !busy) {
      undoRef.current?.focus();
    }
  }, [busy, undo]);

  const toggle = useCallback(
    (id: NodeId): void => {
      const next = new Set(savedFolds);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      setFolds(next);
      saveFolds(foldedKey, next);
    },
    [savedFolds, foldedKey],
  );

  const open = useCallback(
    (dialog: OutlineDialogMode): void => {
      const active = document.activeElement;
      returnFocusRef.current = null;
      if (active instanceof HTMLElement) {
        returnFocusRef.current = active;
      }
      clearProblem();
      setMode(dialog);
    },
    [clearProblem],
  );

  const submit = useCallback(
    (change: OutlineChange): void => {
      if (busy) {
        return;
      }
      start(
        { ...address, change },
        {
          savedStatus: OUTLINE_STATUS[change.kind],
          show: (): void => {
            if (change.kind === "move") {
              focusHandleRef.current = { visit, id: change.id };
              preview({ visit, id: change.id, to: change.to });
            }
          },
          keep: (): void => {
            let parent: NodeId | null | undefined;
            if (change.kind === "move") {
              parent = change.to.parentId;
            } else if (change.kind === "add") {
              parent = change.inside;
            } else if (change.kind === "undo") {
              focusHandleRef.current = { visit, id: change.id };
            }
            if (parent !== undefined) {
              const opened = foldsShowing(savedFolds, outline.nodes, parent);
              setFolds(opened);
              saveFolds(foldedKey, opened);
            }
            setMode(undefined);
          },
        },
      );
    },
    [
      address,
      busy,
      foldedKey,
      outline.nodes,
      preview,
      savedFolds,
      start,
      visit,
    ],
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

  function restoreFocus(): string | undefined {
    if (mode !== undefined) {
      return undefined;
    }
    const { current } = focusHandleRef;
    if (!busy) {
      focusHandleRef.current = undefined;
    }
    if (current?.visit === visit) {
      return current.id;
    }
    return undefined;
  }

  function place(
    raw: string,
    target: string | undefined,
    edge: TreeEdge,
  ): void {
    const id = NODE_ID.safeParse(raw).data;
    if (id === undefined) {
      return;
    }
    if (target === undefined) {
      move(id, { parentId: null });
    } else {
      const node = nodes.find((each) => each.id === target);
      if (node !== undefined) {
        move(id, dropDestination(nodes, node, edge));
      }
    }
  }

  function step(id: string, direction: "up" | "down"): void {
    const node = nodes.find((each) => each.id === id);
    if (node !== undefined) {
      const destination = siblingMove(nodes, node, direction);
      if (destination !== undefined) {
        move(node.id, destination);
      }
    }
  }

  const addTopic = useCallback((): void => {
    open({ kind: "topic" });
  }, [open]);
  const closeDialog = useCallback((): void => {
    setMode(undefined);
  }, []);
  const restoreDialogFocus = useCallback(
    (event: Event): void => {
      event.preventDefault();
      if (focusHandleRef.current?.visit !== visit) {
        const target = returnFocusRef.current;
        if (target?.isConnected === true) {
          target.focus();
        } else {
          topicRef.current?.focus();
        }
      }
    },
    [visit],
  );
  let after = outline.lastEdited;
  if (!nodes.some(({ id }) => id === after)) {
    after = undefined;
  }
  return (
    <PageWorkspace
      inset="quest"
      flow="flex flex-col gap-4"
      className="list-page"
    >
      <OutlineHeading
        address={address}
        back={back}
        quest={quest}
        title={title}
        nodes={nodes}
      />
      {nodes.length === 0 && <ScrollEmpty>{COPY.empty}</ScrollEmpty>}
      <ReorderableList
        label={COPY.outline}
        className="min-w-0 pb-3 data-[root-drop=true]:inset-shadow-outline-after"
        tree={{
          place,
          step,
          busy,
          restoreFocus,
        }}
      >
        {outlineRows(nodes, folded).map((row) => (
          <EssayNode
            key={row.node.id}
            row={row}
            preview={outline.previews?.[row.node.id]}
            address={address}
            busy={busy}
            folded={folded.has(row.node.id)}
            marked={row.node.id === after}
            up={siblingMove(nodes, row.node, "up")}
            down={siblingMove(nodes, row.node, "down")}
            toggle={toggle}
            move={move}
            open={open}
            remove={remove}
          />
        ))}
      </ReorderableList>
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
      <OutlineDock
        address={address}
        nodes={nodes}
        after={after}
        topicRef={topicRef}
        busy={busy}
        addTopic={addTopic}
      />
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
