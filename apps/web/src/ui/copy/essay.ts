function words(count: number): string {
  if (count === 1) {
    return "1 word";
  }
  return `${count.toLocaleString("en-US")} words`;
}

function paragraphs(count: number): string {
  if (count === 1) {
    return "1 paragraph";
  }
  return `${count.toLocaleString("en-US")} paragraphs`;
}

const ESSAY_COPY = Object.freeze({
  back: (quest: string): string => `Back to ${quest}`,
  words,
  paragraphs,
  summary: (wordCount: number, paragraphCount: number): string =>
    `${words(wordCount)} · ${paragraphs(paragraphCount)}`,
  sectionCount: (count: number): string => `${count.toLocaleString("en-US")} ¶`,
  outline: "Outline",
  empty: "Add a section to plan or a paragraph to write.",
  plan: "plan",
  lastEdited: "Last edited paragraph",
  write: "Write",
  paragraph: "+ Paragraph",
  section: "+ Section",
  tools: "Tools",
  dock: "Essay actions",
  addSection: "Add section",
  addParagraph: "Add paragraph",
  sectionName: "Section name",
  paragraphText: "Paragraph text",
  title: "Essay title",
  save: "Save",
  close: "Close",
  actions: (node: string): string => `Actions for ${node}`,
  up: "Move up",
  down: "Move down",
  moveTo: "Move to section",
  destination: "Destination",
  root: "Essay root",
  rename: "Rename",
  insertAfter: "Insert paragraph after",
  remove: "Remove",
  removeEssay: "Remove essay",
  removeConfirm: "Remove this essay and its entire outline?",
  cancel: "Cancel",
  undo: "Undo",
  removed: "Removed from the outline.",
  restored: "Restored to the outline.",
  moved: "Moved in the outline.",
  unavailable: "The essay or outline node is no longer available.",
  destinationMissing: "The destination is no longer available.",
  cycle: "A section can’t move into itself or a section inside it.",
  failed: "The change wasn’t saved. Try again.",
  invalid: "Check the name or paragraph text and try again.",
});

export { ESSAY_COPY };
