const EDITABLE_LIST_COPY = {
  // The edit button's name keeps the text it shows (WCAG 2.5.3).
  edit: (label: string, text: string): string => `${label} “${text}”`,
  reorder: (text: string): string => `Reorder “${text}”`,
  dragHint: "Drag to reorder, or use the up and down arrow keys",
  reordered: "List order saved.",
  failed: "The order couldn’t be saved. Try again.",
};

export { EDITABLE_LIST_COPY };
