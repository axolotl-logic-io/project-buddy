const EDITABLE_LIST_COPY = {
  // The edit button's name keeps the text it shows (WCAG 2.5.3).
  edit: (label: string, text: string): string => `${label} “${text}”`,
  saving: "Saving…",
};

export { EDITABLE_LIST_COPY };
