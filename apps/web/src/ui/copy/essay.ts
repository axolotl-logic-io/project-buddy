import { formatCount } from "@/ui/copy/count.ts";

function wordCount(count: number): string {
  return formatCount(count);
}

function wordUnit(count: number): "word" | "words" {
  if (count === 1) {
    return "word";
  }
  return "words";
}

function words(count: number): string {
  return `${wordCount(count)} ${wordUnit(count)}`;
}

function paragraphs(count: number): string {
  if (count === 1) {
    return "1 paragraph";
  }
  return `${formatCount(count)} paragraphs`;
}

const ESSAY_COPY = Object.freeze({
  back: (quest: string): string => `Back to ${quest}`,
  words,
  wordCount,
  wordUnit,
  paragraphs,
  summary: (count: number, paragraphCount: number): string =>
    `${words(count)} · ${paragraphs(paragraphCount)}`,
  topicCount: (count: number): string => `${count.toLocaleString("en-US")} ¶`,
  outline: "Outline",
  export: "Export",
  exportFormats: "Export format",
  rich: "Rich",
  plain: "Plain",
  markdown: "Markdown",
  word: "Word",
  topicHeadings: "Topic headings",
  topicsOmitted: (names: readonly string[]): string =>
    `Left out ${names.join(", ")} because there are no paragraphs.`,
  worksCited: "Works Cited",
  copy: "Copy",
  copied: "Copied",
  clipboardRefused:
    "Couldn’t copy to the clipboard. The preview text is selected so you can copy it.",
  download: (filename: string): string => `Download ${filename}`,
  preparingDownload: "Preparing download…",
  downloadFailed: "Couldn’t prepare the download. Try again.",
  empty: "Add a topic or a paragraph to begin.",
  lastEdited: "Last edited paragraph",
  write: "Write",
  paragraph: "+ Paragraph",
  topic: "+ Topic",
  tools: "Tools",
  toolTabs: { essay: "Essay", timer: "Timer", quest: "Quest" },
  dayTotals: "Day totals",
  today: "Today",
  writingProgress: (total: string, remaining: number): string =>
    `${total} today · ${words(remaining)} to the next experience`,
  dock: "Essay actions",
  addTopic: "Add topic",
  topicName: "Topic name",
  paragraphText: "Paragraph text",
  paragraphPlace: (place: number, count: number): string =>
    `¶ ${formatCount(place)} / ${formatCount(count)}`,
  backToEssay: (title: string): string => `Back to ${title}`,
  paragraphDock: "Paragraph editor actions",
  previous: "Previous",
  next: "Next",
  context: "Context",
  contextTopic: (position: string, topic: string): string =>
    `${position} · ${topic}`,
  contextTitle: "Show around this paragraph",
  contextModes: {
    none: "None",
    before: "Before",
    after: "After",
    both: "Both",
    all: "All paragraphs",
  },
  cite: "Cite",
  citationPicker: "Find a citation",
  citationSearch: "Search author or title",
  citation: "Citation",
  citationName: (text: string): string => `Citation: ${text}`,
  missingCitationName: (name: string): string => `${name}, no longer in Zotero`,
  citationText: "Citation text",
  citationPreview: (text: string): string => `(${text})`,
  defaultCitationText: (text: string): string =>
    `Default: ${text} · Clear to use the default`,
  citationLength: "Use one line of up to 80 characters.",
  citationDone: "Done",
  openInZotero: "Open in Zotero",
  noLongerInZotero: "no longer in Zotero",
  replaceCitation: "Find a replacement",
  noCitationCollections:
    "Citations come from Zotero Collection lists. On your quest, choose New list, then Zotero Collection to import one.",
  noMatchingReferences: "No references match your search.",
  noReferences: "There are no references in these Zotero Collection lists.",
  citationNeedsSync:
    "Sync the Zotero Collection list for default citation text.",
  referenceUnavailable:
    "A reference changed while you were writing. Remove its citation, then save again.",
  buriedMatches: (count: number): string => {
    if (count === 1) {
      return "1 buried reference matches";
    }
    return `${formatCount(count)} buried references match`;
  },
  showBuried: "Show",
  hideBuried: "Hide",
  join: "Join with previous paragraph",
  paragraphSaved: "Paragraph saved.",
  paragraphLength: "Each paragraph can hold up to 10,000 characters.",
  unsaved: "Save your changes before leaving?",
  saveAndLeave: "Save and leave",
  discard: "Discard changes",
  keepWriting: "Keep writing",
  conflict: "This paragraph changed while you were writing.",
  savedText: "Newer saved text",
  savedBy: (writer: string): string => `Saved by ${writer} · `,
  unknownWriter: "Unknown writer",
  paragraphRemoved: "This paragraph was removed.",
  saveAnyway: "Save anyway",
  acceptNewerText: "Use theirs",
  title: "Essay title",
  save: "Save",
  close: "Close",
  actions: (node: string): string => `Actions for ${node}`,
  up: "Move up",
  down: "Move down",
  moveTo: "Move to topic",
  destination: "Destination",
  root: "Essay root",
  rename: "Rename",
  insertAfter: "Insert paragraph after",
  insertParagraphInside: "Insert paragraph inside",
  insertTopicInside: "Insert topic inside",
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
  cycle: "A topic can’t move into itself or a topic inside it.",
  failed: "The change wasn’t saved. Try again.",
  invalid: "Check the name or paragraph text and try again.",
});

export { ESSAY_COPY };
