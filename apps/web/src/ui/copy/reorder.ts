// A reorderable list's handles and what a screen reader hears after a move
// (src/components/ui/reorderable-list.tsx).
const REORDER_COPY = {
  reorder: (text: string): string => `Reorder “${text}”`,
  dragHint: "Drag to reorder, or use the up and down arrow keys",
  reordered: "List order saved.",
  failed: "The order couldn’t be saved. Try again.",
};

export { REORDER_COPY };
