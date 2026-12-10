// A reorderable list's handles and what a screen reader hears after a move
// (src/components/ui/reorderable-list.tsx).
const REORDER_COPY = {
  reorder: (text: string): string => `Reorder “${text}”`,
  dragHint: "Drag to reorder, or use the up and down arrow keys",
  tileHint: "Drag to arrange, or choose a placement with this handle",
  place: (edge: "above" | "below" | "left" | "right", text: string): string => {
    if (edge === "left" || edge === "right") {
      return `Place to the ${edge} of “${text}”`;
    }
    return `Place ${edge} “${text}”`;
  },
  reordered: "Order saved.",
  failed: "The order couldn’t be saved. Try again.",
};

export { REORDER_COPY };
