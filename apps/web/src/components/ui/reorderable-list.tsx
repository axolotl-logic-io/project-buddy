"use client";

import {
  type ComponentPropsWithoutRef,
  createContext,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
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

const DRAG_THRESHOLD = 4;
const OUTER_DROP_FRACTION = 0.25;
const MIDPOINT = 0.5;

interface Point {
  readonly x: number;
  readonly y: number;
}

type TileEdge = "above" | "below" | "left" | "right";

interface TileDrop {
  readonly target: string;
  readonly edge: TileEdge;
}

const TILE_EDGES: readonly {
  readonly edge: TileEdge;
  readonly icon:
    | "chevron-up"
    | "chevron-down"
    | "chevron-left"
    | "chevron-right";
}[] = [
  { edge: "above", icon: "chevron-up" },
  { edge: "left", icon: "chevron-left" },
  { edge: "right", icon: "chevron-right" },
  { edge: "below", icon: "chevron-down" },
];

interface Reorder {
  readonly dragging: string | undefined;
  readonly before: string | undefined;
  readonly tileDrop?: TileDrop | undefined;
  readonly selected?: string | undefined;
  readonly select?: (id: string) => void;
  readonly closePlacement?: () => void;
  readonly place?: (destination: TileDrop) => void;
  readonly start: (id: string) => void;
  readonly move: (x: number, y: number, source?: string) => void;
  readonly drop: (point?: Point) => void;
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

function tileAt(
  list: HTMLUListElement,
  dragged: string,
  x: number,
  y: number,
): TileDrop | undefined {
  // Distance to the tile itself is zero inside it and grows beyond its
  // edges. This extends the drop zones into gaps and past the grid.
  let closest: { readonly target: string; readonly box: DOMRect } | undefined;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const item of list.children) {
    const target = item.getAttribute("data-reorder-item");
    if (target !== null) {
      const box = item.getBoundingClientRect();
      const distance = Math.hypot(
        Math.max(box.left - x, x - box.right, 0),
        Math.max(box.top - y, y - box.bottom, 0),
      );
      if (target === dragged && distance === 0) {
        return undefined;
      }
      if (target !== dragged && distance < nearestDistance) {
        closest = { target, box };
        nearestDistance = distance;
      }
    }
  }
  if (closest === undefined) {
    return undefined;
  }
  const { target, box } = closest;
  const wide =
    getComputedStyle(list).getPropertyValue("--tile-columns").trim() === "2";
  let outer = MIDPOINT;
  if (wide) {
    outer = OUTER_DROP_FRACTION;
    if (y >= box.top && y <= box.bottom) {
      if (x < box.left) {
        return { target, edge: "left" };
      }
      if (x > box.right) {
        return { target, edge: "right" };
      }
    }
  }
  const depth = (y - box.top) / box.height;
  if (depth < outer) {
    return { target, edge: "above" };
  }
  if (depth >= 1 - outer) {
    return { target, edge: "below" };
  }
  if (x < box.left + box.width / 2) {
    return { target, edge: "left" };
  }
  return { target, edge: "right" };
}

// A list whose items people put in their own order: each item's handle
// drags with a mouse, pen or touch, or moves the item up or down a place
// with the arrow keys. onMove(id, before) saves a move of the item id to
// just before the item before, or to the end when before is undefined, and
// answers whether it was saved. Focus stays on the moved item's handle,
// and a screen reader hears whether the order was saved. Without onMove,
// the items show no handles. As cards, the items wrap into a grid, such as
// a tally list's counter cards. Tiles can be placed at an edge of another
// tile, with the edge passed to onMove. Their styles set the columns.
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
  readonly layout?: "rows" | "cards" | "tiles";
  readonly onMove?:
    | ((
        id: string,
        target: string | undefined,
        edge?: TileEdge,
      ) => Promise<boolean>)
    | undefined;
}): JSX.Element {
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | undefined>();
  const [before, setBefore] = useState<string | undefined>();
  const [tileDrop, setTileDrop] = useState<TileDrop | undefined>();
  const [selected, setSelected] = useState<string | undefined>();
  const [announcement, setAnnouncement] = useState("");
  // Pointer-up can arrive before React has painted the drag started by a move.
  const draggedIdRef = useRef<string | undefined>(undefined);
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
    draggedIdRef.current = id;
    setDragging(id);
    targetRef.current = id;
    setBefore(id);
    setSelected(undefined);
  }, []);
  const cancel = useCallback((): void => {
    draggedIdRef.current = undefined;
    setDragging(undefined);
    setBefore(undefined);
    setTileDrop(undefined);
  }, []);
  const reorder = useCallback(
    (id: string, target: string | undefined, edge?: TileEdge): void => {
      if (onMove === undefined || id === target) {
        return;
      }
      setAnnouncement("");
      setSelected(undefined);
      // Moving an item's element can take focus from its handle, and the
      // handle can be disabled until the save is shown, so its focus is
      // put back once the handle is in its place and enabled.
      focusAfterMoveRef.current = id;
      onMove(id, target, edge)
        .then((saved) => {
          let message = REORDER_COPY.failed;
          if (saved) {
            message = REORDER_COPY.reordered;
          }
          setAnnouncement(message);
        })
        .catch(() => {
          setAnnouncement(REORDER_COPY.failed);
        });
    },
    [onMove],
  );
  const move = useCallback(
    (x: number, y: number, source?: string): void => {
      const list = listRef.current;
      if (list === null) {
        return;
      }
      if (layout === "tiles" && source !== undefined) {
        setTileDrop(tileAt(list, source, x, y));
        return;
      }
      const bounds = list.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right) {
        targetRef.current = draggedIdRef.current;
        setBefore(draggedIdRef.current);
        return;
      }
      const rows = Array.from(list.children).filter(
        (row) => row instanceof HTMLElement,
      );
      const target = rows.find((row) => {
        const box = row.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      const { reorderItem } = target?.dataset ?? {};
      targetRef.current = reorderItem;
      setBefore(targetRef.current);
    },
    [layout],
  );
  const drop = useCallback(
    (point?: Point): void => {
      const draggedId = draggedIdRef.current;
      if (draggedId !== undefined) {
        if (layout !== "tiles") {
          reorder(draggedId, targetRef.current);
        } else if (listRef.current !== null && point !== undefined) {
          const destination = tileAt(
            listRef.current,
            draggedId,
            point.x,
            point.y,
          );
          if (destination !== undefined) {
            reorder(draggedId, destination.target, destination.edge);
          }
        }
      }
      cancel();
    },
    [cancel, layout, reorder],
  );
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
  const select = useCallback((id: string): void => {
    if (itemIds(listRef.current).length > 1) {
      setSelected((previous) => {
        if (previous === id) {
          return;
        }
        return id;
      });
    }
  }, []);
  const place = useCallback(
    ({ target, edge }: TileDrop): void => {
      if (selected !== undefined) {
        reorder(selected, target, edge);
      }
    },
    [reorder, selected],
  );
  const closePlacement = useCallback((): void => {
    if (selected !== undefined) {
      focusAfterMoveRef.current = selected;
      setSelected(undefined);
    }
  }, [selected]);
  let context: Reorder | undefined;
  if (onMove !== undefined) {
    context = { dragging, before, start, move, drop, cancel, keyboard };
    if (layout === "tiles") {
      context = {
        ...context,
        tileDrop,
        selected,
        select,
        place,
        closePlacement,
      };
    }
  }
  return (
    <ReorderContext value={context}>
      <ul
        ref={listRef}
        aria-label={label}
        className={`relative data-[drop-end=true]:after:absolute data-[drop-end=true]:after:inset-x-0 data-[drop-end=true]:after:bottom-0 data-[drop-end=true]:after:border-primary data-[drop-end=true]:after:border-t-2 ${className}`}
        data-reorder-list={true}
        data-layout={layout}
        data-dragging={dragging !== undefined}
        data-drop-end={
          layout !== "tiles" && dragging !== undefined && before === undefined
        }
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
  tileLabel,
  className = "",
  ...attributes
}: Omit<ComponentPropsWithoutRef<"li">, "id"> & {
  readonly id: string;
  readonly children: ReactNode;
  readonly tileLabel?: string;
}): JSX.Element {
  const reorder = use(ReorderContext);
  const place = reorder?.place;
  let dropEdge: TileEdge | undefined;
  if (reorder?.dragging !== undefined && reorder.tileDrop?.target === id) {
    const { edge } = reorder.tileDrop;
    dropEdge = edge;
  }
  return (
    <li
      {...attributes}
      className={`relative data-[dragging=true]:opacity-50 data-[drop-before=true]:before:absolute data-[drop-before=true]:before:inset-x-0 data-[drop-before=true]:before:border-primary data-[drop-before=true]:before:border-t-2 ${className}`}
      data-reorder-item={id}
      data-dragging={reorder?.dragging === id}
      data-drop-edge={dropEdge}
      data-tile-selected={reorder?.selected === id}
      data-drop-before={
        reorder?.select === undefined &&
        reorder?.dragging !== undefined &&
        reorder.before === id
      }
    >
      {tileLabel !== undefined &&
        place !== undefined &&
        reorder?.selected !== undefined &&
        reorder.selected !== id && (
          <div className="flex flex-wrap items-center justify-center gap-1 rounded-control border border-line bg-field">
            {TILE_EDGES.map(({ edge, icon }) => (
              <TilePlacement
                key={edge}
                target={id}
                edge={edge}
                icon={icon}
                label={tileLabel}
                place={place}
              />
            ))}
          </div>
        )}
      {children}
    </li>
  );
}

function TilePlacement({
  target,
  edge,
  icon,
  label,
  place,
}: {
  readonly target: string;
  readonly edge: TileEdge;
  readonly icon: (typeof TILE_EDGES)[number]["icon"];
  readonly label: string;
  readonly place: (destination: TileDrop) => void;
}): JSX.Element {
  const choose = useCallback((): void => {
    place({ target, edge });
  }, [edge, place, target]);
  const reorder = use(ReorderContext);
  const keyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>): void => {
      if (event.key === "Escape") {
        reorder?.closePlacement?.();
      }
    },
    [reorder],
  );
  const name = REORDER_COPY.place(edge, label);
  return (
    <Button
      variant="quiet"
      title={name}
      aria-label={name}
      onClick={choose}
      onKeyDown={keyDown}
    >
      <Icon name={icon} />
    </Button>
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
  const pointerOriginRef = useRef<Point | undefined>(undefined);
  const draggedRef = useRef(false);
  const select = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      if (event.detail === 0 || !draggedRef.current) {
        reorder?.select?.(id);
      }
    },
    [id, reorder],
  );
  const pointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.button !== 0 || !event.isPrimary) {
        return;
      }
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      draggedRef.current = false;
      if (reorder?.select === undefined) {
        reorder?.start(id);
      } else {
        pointerOriginRef.current = { x: event.clientX, y: event.clientY };
      }
    },
    [id, reorder],
  );
  const pointerMove = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        return;
      }
      const origin = pointerOriginRef.current;
      if (origin !== undefined && !draggedRef.current) {
        if (
          Math.hypot(event.clientX - origin.x, event.clientY - origin.y) <
          DRAG_THRESHOLD
        ) {
          return;
        }
        draggedRef.current = true;
        reorder?.start(id);
      }
      reorder?.move(event.clientX, event.clientY, id);
    },
    [id, reorder],
  );
  const pointerUp = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
        reorder?.drop({ x: event.clientX, y: event.clientY });
        pointerOriginRef.current = undefined;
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
        reorder?.closePlacement?.();
      }
    },
    [id, reorder],
  );
  if (reorder === undefined) {
    return null;
  }
  let hint: string = REORDER_COPY.dragHint;
  let pressed: boolean | undefined;
  if (reorder.select !== undefined) {
    hint = REORDER_COPY.tileHint;
    pressed = reorder.selected === id;
  }
  return (
    <Button
      variant="icon"
      className="in-[.pinned-head]:w-8 in-data-outline-node:w-(--target-size) in-[.pinned-head]:min-w-8 cursor-grab touch-none in-[.pinned-head]:px-0 in-data-outline-node:px-0 active:cursor-grabbing"
      data-reorder-handle={true}
      aria-label={REORDER_COPY.reorder(text)}
      title={hint}
      aria-pressed={pressed}
      onClick={select}
      disabled={disabled}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onKeyDown={keyDown}
    >
      <Icon name="grip" />
    </Button>
  );
}

export { MoveHandle, ReorderableItem, ReorderableList, ReorderHandle };
