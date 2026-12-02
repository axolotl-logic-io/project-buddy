"use client";

import type { Route } from "next";
import Link from "next/link";
import {
  type JSX,
  useCallback,
  useId,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  ActionsMenu,
  MenuAction,
  MenuLink,
} from "@/components/ui/actions-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { MoveHandle } from "@/components/ui/reorderable-list.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";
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
import { essayExportPath, paragraphPath } from "@/essays/paragraph.ts";
import type { UserId } from "@/ids.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { EssaySettings } from "./essay-settings.tsx";
import { OutlineDialog } from "./outline-dialog.tsx";
import {
  dropDestination,
  movePreview,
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

const PROBLEMS: Readonly<
  Record<"unavailable" | "destination" | "cycle" | "invalid", string>
> = {
  unavailable: COPY.unavailable,
  destination: COPY.destinationMissing,
  cycle: COPY.cycle,
  invalid: COPY.invalid,
};

const MAX_VISUAL_DEPTH = 5;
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
  const fold = useCallback((): void => toggle(node.id), [node.id, toggle]);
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
  const moveTo = useCallback(
    (): void => open({ kind: "move", node }),
    [node, open],
  );
  const rename = useCallback(
    (): void => open({ kind: "rename", node }),
    [node, open],
  );
  const removeNode = useCallback(
    (): void => remove(node.id),
    [node.id, remove],
  );
  let size: string = COPY.plan;
  let sizeLabel: string | undefined;
  let chevron: "chevron-right" | "chevron-down" = "chevron-right";
  if (!folded) {
    chevron = "chevron-down";
  }
  if (node.kind === "paragraph") {
    const words = wordCount(node.content);
    size = words.toLocaleString("en-US");
    sizeLabel = COPY.words(words);
  } else if (count > 0) {
    size = COPY.sectionCount(count);
    sizeLabel = COPY.paragraphs(count);
  }
  return (
    <li
      className="essay-node"
      data-outline-node={node.id}
      data-kind={node.kind}
      data-depth={Math.min(depth, MAX_VISUAL_DEPTH)}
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
      {node.kind === "section" && (
        <Button
          variant="quiet"
          className="essay-section-name"
          aria-expanded={!folded}
          onClick={fold}
        >
          <Icon name={chevron} />
          <span className="wrap-anywhere">{label}</span>
        </Button>
      )}
      {node.kind === "paragraph" && (
        <Link
          className="essay-paragraph-name"
          title={label}
          href={paragraphPath(address, { id: node.id })}
        >
          {label}
        </Link>
      )}
      <span
        className="essay-node-size"
        data-plan={node.kind === "section" && count === 0}
      >
        <span aria-hidden={sizeLabel !== undefined}>{size}</span>
        {sizeLabel !== undefined && (
          <span className="sr-only">{sizeLabel}</span>
        )}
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
        {node.kind === "section" && (
          <MenuAction icon="pencil" onSelect={rename}>
            {COPY.rename}
          </MenuAction>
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
  const [settings, setSettings] = useState<boolean>(false);
  const settingsId = useId();
  const [nodes, preview] = useOptimistic(
    outline.nodes,
    (current, change: { id: NodeId; to: Destination }) =>
      movePreview(current, change.id, change.to),
  );
  const [busy, startChange] = useTransition();
  const [mode, setMode] = useState<OutlineDialogMode>();
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const [undo, setUndo] =
    useState<Extract<OutlineResult, { kind: "saved" }>["undo"]>();
  const [folds, setFolded] = useState<ReadonlySet<string> | undefined>(
    undefined,
  );
  const hydrated = useHydrated();
  const [dragging, setDragging] = useState<NodeId>();
  const [drop, setDrop] = useState<Drop>();
  const foldedKey = `essay-folds:${viewer}:${address.essayId}`;
  const outlineRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const focusHandleRef = useRef<NodeId | undefined>(undefined);
  const pointerRef = useRef<{ id: NodeId; drop?: Drop } | undefined>(undefined);

  let folded = folds ?? NO_FOLDS;
  if (folds === undefined && hydrated) {
    folded = readFolds(foldedKey);
  }
  const toggleSettings = useCallback(
    (): void => setSettings((shown) => !shown),
    [],
  );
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
      setFolded(next);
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
    setProblem("");
    setMode(dialog);
  }, []);

  const submit = useCallback(
    (change: OutlineChange): void => {
      if (busy) {
        return;
      }
      setProblem("");
      setStatus("");
      setUndo(undefined);
      startChange(async () => {
        if (change.kind === "move") {
          focusHandleRef.current = change.id;
          // Reveal the destination during the move. Persist it only on success.
          setFolded(readFoldsAfterMove(folded, nodes, change.to.parentId));
          preview(change);
        }
        let result: Awaited<ReturnType<typeof changeOutlineAction>>;
        try {
          result = await changeOutlineAction({ ...address, change });
        } catch {
          setFolded(folded);
          setProblem(COPY.failed);
          return;
        }
        if (result.kind !== "saved") {
          setFolded(folded);
          setProblem(PROBLEMS[result.kind]);
          return;
        }
        if (change.kind === "move") {
          saveFolds(
            foldedKey,
            readFoldsAfterMove(folded, nodes, change.to.parentId),
          );
          setStatus(COPY.moved);
        } else if (change.kind === "remove") {
          setUndo(result.undo);
          setStatus(COPY.removed);
        } else if (change.kind === "undo") {
          focusHandleRef.current = change.id;
          setStatus(COPY.restored);
        }
        setMode(undefined);
      });
    },
    [address, busy, folded, foldedKey, nodes, preview],
  );

  const move = useCallback(
    (id: NodeId, to: Destination): void => {
      submit({ kind: "move", id, to });
    },
    [submit],
  );
  const remove = useCallback(
    (id: NodeId): void => submit({ kind: "remove", id }),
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
  const addSection = useCallback(
    (): void => open({ kind: "section", after }),
    [after, open],
  );
  const closeDialog = useCallback((): void => setMode(undefined), []);
  const restoreDialogFocus = useCallback((event: Event): void => {
    event.preventDefault();
    if (focusHandleRef.current === undefined) {
      const target = returnFocusRef.current;
      if (target?.isConnected === true) {
        target.focus();
      } else {
        sectionRef.current?.focus();
      }
    }
  }, []);
  return (
    <div className="page-workspace quest-folio essay-page list-page">
      <header className="list-page-top">
        <div className="essay-back-row">
          <Link
            className="list-page-back"
            href={back}
            aria-label={COPY.back(quest)}
          >
            <Icon name="chevron-left" />
            <span className="list-page-back-name">{quest}</span>
          </Link>
          <Button
            variant="quiet"
            className="list-page-settings-open"
            aria-label={LISTS_COPY.settings}
            aria-expanded={settings}
            aria-controls={settingsId}
            onClick={toggleSettings}
          >
            <Icon name="settings" />
          </Button>
        </div>
        <h2 className="quest-focus-title wrap-anywhere">{title}</h2>
        <p className="list-section-size">
          {COPY.summary(summary.words, summary.paragraphs)}
        </p>
        <Button asChild={true} variant="quiet">
          <Link href={essayExportPath(address)}>{COPY.export}</Link>
        </Button>
        <div id={settingsId} className="list-page-settings" hidden={!settings}>
          {settings === true && (
            <EssaySettings address={address} title={title} />
          )}
        </div>
      </header>
      {nodes.length === 0 && <p className="list-page-empty">{COPY.empty}</p>}
      <div
        className="essay-outline"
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
      <FormStatus>{status}</FormStatus>
      {undo !== undefined && (
        <Button ref={undoRef} variant="quiet" disabled={busy} onClick={restore}>
          {COPY.undo}
        </Button>
      )}
      <fieldset className="essay-dock">
        <legend className="sr-only">{COPY.dock}</legend>
        <Button asChild={true}>
          <Link href={writeTo}>
            <Icon name="pencil" />
            {COPY.write}
          </Link>
        </Button>
        <Button asChild={true} variant="quiet">
          <Link href={paragraphPath(address, { after })}>
            <Icon name="list-essay" />
            {COPY.paragraph}
          </Link>
        </Button>
        <Button
          ref={sectionRef}
          variant="secondary"
          disabled={busy}
          onClick={addSection}
        >
          <Icon name="section" />
          {COPY.section}
        </Button>
        <Button variant="secondary" disabled={true}>
          <Icon name="hourglass" />
          {COPY.tools}
        </Button>
      </fieldset>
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
    </div>
  );
}

function readFoldsAfterMove(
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
