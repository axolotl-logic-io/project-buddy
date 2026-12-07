"use client";

import {
  type ComponentPropsWithoutRef,
  createContext,
  type JSX,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";

interface Reorder {
  readonly dragging: string | undefined;
  readonly before: string | undefined;
  readonly start: (id: string) => void;
  readonly move: (x: number, y: number) => void;
  readonly drop: () => void;
  readonly cancel: () => void;
  readonly keyboard: (id: string, direction: "up" | "down") => void;
}

const ReorderContext = createContext<Reorder | undefined>(undefined);
ReorderContext.displayName = "Reorder";

// The id of each item in the list element, in the order it shows them.
function itemIds(list: HTMLUListElement | null): string[] {
  return Array.from(list?.children ?? []).flatMap((row) => {
    if (!(row instanceof HTMLElement)) {
      return [];
    }
    const { reorderItem } = row.dataset;
    if (reorderItem === undefined) {
      return [];
    }
    return [reorderItem];
  });
}

// A list whose items people put in their own order: each item's handle
// drags with a mouse, pen or touch, or moves the item up or down a place
// with the arrow keys. onMove(id, before) saves a move of the item id to
// just before the item before, or to the end when before is undefined, and
// answers whether it was saved. Focus stays on the moved item's handle,
// and a screen reader hears whether the order was saved. Without onMove,
// the items show no handles. As cards, the items wrap into a grid, such as
// a tally list's counter cards. In columns, the items fill one column
// before the next, as a quest's pinned lists do, and its styles set the
// columns.
function ReorderableList({
  children,
  label,
  className,
  layout = "rows",
  onMove,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly className: string;
  readonly layout?: "rows" | "cards" | "columns";
  readonly onMove?:
    | ((id: string, before: string | undefined) => Promise<boolean>)
    | undefined;
}): JSX.Element {
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | undefined>();
  const [before, setBefore] = useState<string | undefined>();
  const [announcement, setAnnouncement] = useState("");
  const targetRef = useRef<string | undefined>(undefined);
  const focusAfterMoveRef = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const id = focusAfterMoveRef.current;
    if (id === undefined) {
      return;
    }
    const row = Array.from(listRef.current?.children ?? []).find(
      (item) => item.getAttribute("data-reorder-item") === id,
    );
    const handle = row?.querySelector<HTMLButtonElement>(
      "[data-reorder-handle]:enabled",
    );
    if (handle !== undefined && handle !== null) {
      focusAfterMoveRef.current = undefined;
      handle.focus();
    }
  });
  const start = useCallback((id: string): void => {
    setDragging(id);
    targetRef.current = id;
    setBefore(id);
  }, []);
  const cancel = useCallback((): void => {
    setDragging(undefined);
    setBefore(undefined);
  }, []);
  const reorder = useCallback(
    (id: string, target: string | undefined): void => {
      if (onMove === undefined || id === target) {
        return;
      }
      setAnnouncement("");
      // Moving an item's element can take focus from its handle, and the
      // handle can be disabled until the save is shown, so its focus is
      // put back once the handle is in its place and enabled.
      focusAfterMoveRef.current = id;
      onMove(id, target)
        .then((saved) => {
          if (saved) {
            setAnnouncement(REORDER_COPY.reordered);
          }
        })
        .catch(() => {
          setAnnouncement(REORDER_COPY.failed);
        });
    },
    [onMove],
  );
  const move = useCallback(
    (x: number, y: number): void => {
      const list = listRef.current;
      if (list === null) {
        return;
      }
      const bounds = list.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right) {
        targetRef.current = dragging;
        setBefore(dragging);
        return;
      }
      const rows = Array.from(list.children).filter(
        (row) => row instanceof HTMLElement,
      );
      const target = rows.find((row) => {
        const box = row.getBoundingClientRect();
        // In columns, the items fill one column before the next, so the
        // first item of a column to the right ends the pointer's column.
        if (layout === "columns") {
          if (box.left > x) {
            return true;
          }
          if (box.right < x) {
            return false;
          }
        }
        return y < box.top + box.height / 2;
      });
      const { reorderItem } = target?.dataset ?? {};
      targetRef.current = reorderItem;
      setBefore(targetRef.current);
    },
    [dragging, layout],
  );
  const drop = useCallback((): void => {
    if (dragging !== undefined) {
      reorder(dragging, targetRef.current);
    }
    cancel();
  }, [cancel, dragging, reorder]);
  const keyboard = useCallback(
    (id: string, direction: "up" | "down"): void => {
      const ids = itemIds(listRef.current);
      const index = ids.indexOf(id);
      if (index < 0) {
        return;
      }
      if (direction === "up") {
        if (index > 0) {
          reorder(id, ids[index - 1]);
        }
      } else if (index < ids.length - 1) {
        reorder(id, ids[index + 2]);
      }
    },
    [reorder],
  );
  let context: Reorder | undefined;
  if (onMove !== undefined) {
    context = { dragging, before, start, move, drop, cancel, keyboard };
  }
  return (
    <ReorderContext value={context}>
      <ul
        ref={listRef}
        aria-label={label}
        className={className}
        data-reorder-list={true}
        data-layout={layout}
        data-dragging={dragging !== undefined}
        data-drop-end={dragging !== undefined && before === undefined}
      >
        {children}
      </ul>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </ReorderContext>
  );
}

// One item of a ReorderableList, as an li element with these attributes,
// which shows where a dragged item would go.
function ReorderableItem({
  id,
  children,
  ...attributes
}: Omit<ComponentPropsWithoutRef<"li">, "id"> & {
  readonly id: string;
  readonly children: ReactNode;
}): JSX.Element {
  const reorder = use(ReorderContext);
  return (
    <li
      {...attributes}
      data-reorder-item={id}
      data-dragging={reorder?.dragging === id}
      data-drop-before={
        reorder?.dragging !== undefined && reorder.before === id
      }
    >
      {children}
    </li>
  );
}

// The handle that moves the item id of the ReorderableList it is in, named
// for the item's text; nothing while the list takes no moves.
function ReorderHandle({
  id,
  text,
  disabled = false,
}: {
  readonly id: string;
  readonly text: string;
  readonly disabled?: boolean;
}): JSX.Element | null {
  const reorder = use(ReorderContext);
  return (
    <MoveHandle id={id} text={text} disabled={disabled} reorder={reorder} />
  );
}

function MoveHandle({
  id,
  text,
  disabled,
  reorder,
}: {
  readonly id: string;
  readonly text: string;
  readonly disabled: boolean;
  readonly reorder: Reorder | undefined;
}): JSX.Element | null {
  const pointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      reorder?.start(id);
    },
    [id, reorder],
  );
  const pointerMove = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        reorder?.move(event.clientX, event.clientY);
      }
    },
    [reorder],
  );
  const pointerUp = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
        reorder?.drop();
      }
    },
    [reorder],
  );
  const cancelDrag = useCallback((): void => reorder?.cancel(), [reorder]);
  const keyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>): void => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        let direction: "up" | "down" = "up";
        if (event.key === "ArrowDown") {
          direction = "down";
        }
        reorder?.keyboard(id, direction);
      } else if (event.key === "Escape") {
        reorder?.cancel();
      }
    },
    [id, reorder],
  );
  if (reorder === undefined) {
    return null;
  }
  return (
    <Button
      variant="quiet"
      className="reorder-handle"
      data-reorder-handle={true}
      aria-label={REORDER_COPY.reorder(text)}
      title={REORDER_COPY.dragHint}
      disabled={disabled}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={cancelDrag}
      onKeyDown={keyDown}
    >
      <Icon name="grip" />
    </Button>
  );
}

export { MoveHandle, ReorderableItem, ReorderableList, ReorderHandle };
