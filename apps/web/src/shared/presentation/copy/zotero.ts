import { formatCount, formatQuantity } from "./count.ts";
import { SITE_COPY } from "./site.ts";

// Zotero setup in the New passage dialog, the Zotero Collection passage page,
// and its section on the grimoire's overview.
const ZOTERO_COPY = {
  setup: {
    title: "Add a Zotero Collection",
    // The steps of Zotero setup in the New passage dialog.
    steps: {
      connect: "Connect",
      connected: "Connected",
      connectedAs: (username: string): string => `as ${username}`,
      // Disconnects, so the owner can connect another account.
      change: "change",
      collection: "Collection",
      // How many works are directly in a collection, as a screen reader
      // reads the count beside it.
      count: (count: number): string => formatQuantity(count, "work", "works"),
      checkmarks: "Checkmarks",
      optional: "optional",
      checkmarksOff: "Off. Turn on to check references off with a Zotero tag.",
    },
    connect: "Connect Zotero",
    connectHint:
      "Zotero asks you to approve access to your personal library and its notes, then sends you back to this dialog.",
    connected: (username: string): string =>
      `Connected to Zotero as ${username}.`,
    disconnect: "Disconnect Zotero",
    disconnectConfirm: {
      title: "Disconnect Zotero?",
      description: `${SITE_COPY.name} stops reaching your Zotero library. Your Zotero Collection passages stay, and show their last sync until you connect again.`,
      confirm: "Disconnect",
      cancel: "Cancel",
    },
    // After Zotero sends the user back.
    connectedNow: "Zotero is connected.",
    connectFailed:
      "Zotero didn’t connect. If you declined, nothing changed. You can try again.",
    collection: "Collection",
    collectionHint:
      "The passage shows the works directly in this collection. Works only in its subcollections stay out.",
    noCollections: "Your Zotero library has no collections yet.",
    collectionsUnavailable:
      "Zotero didn’t return your collections just now. Try again in a few minutes.",
    chooseCollection: "Choose a collection.",
    checkable: "Checkable",
    checkableHint:
      "Each reference gets a checkmark. Sync saves checkmarks to Zotero as a tag.",
    tag: "Checkmark tag",
    tagHint:
      "Zotero tags apply to an item everywhere it appears. The same item in another collection or passage shows the same checkmark.",
    tagProblem: "Name the tag in 1 to 100 characters on one line.",
    needsWrite:
      "Checkable passages need permission to change your Zotero library.",
    connectWithWrite: "Connect again and approve changes",
    shared:
      "Everyone in this grimoire can see this passage’s references and checkmarks, and mark them. Only you can sync the passage or change its settings.",
    create: "Create and sync",
    creating: "Importing from Zotero…",
    back: (quest: string): string => `Back to ${quest}`,
  },
  // Why a sync or an import stopped, and what to do next.
  problems: {
    "access-ended": `Zotero no longer gives ${SITE_COPY.name} access to this library. Connect Zotero again, then sync.`,
    "collection-missing":
      "This collection is no longer in your Zotero library. You can keep the passage as it is, or remove it.",
    "other-account":
      "Zotero is connected to a different account than this passage’s. Connect the account the collection is in, then sync.",
    "no-write-access":
      "Sending checkmarks and notes needs permission to change your Zotero library and its notes. Connect Zotero again and approve changes, then sync.",
    "zotero-unavailable":
      "Zotero didn’t answer just now. Your references and waiting changes are kept. Try syncing again in a few minutes.",
    "already-syncing":
      "This passage is syncing already. Wait for that sync to finish.",
    "not-configured": "This site isn’t set up to connect to Zotero yet.",
  },
  // Why a passage's collection can't be reached until a sync succeeds.
  unavailable: {
    "access-ended": `${SITE_COPY.name} can’t reach this collection because Zotero access ended.`,
    "collection-missing": `${SITE_COPY.name} can’t reach this collection because it is no longer in the Zotero library.`,
    "other-account": `${SITE_COPY.name} can’t reach this collection because Zotero is connected to a different account.`,
  },
  list: {
    sync: "Sync",
    syncing: "Syncing…",
    // Beside Sync: how many checkmark changes and notes wait for it.
    pending: ({
      marks,
      notes,
    }: {
      readonly marks: number;
      readonly notes: number;
    }): string => {
      const things: string[] = [];
      if (marks > 0) {
        things.push(formatQuantity(marks, "checkmark", "checkmarks"));
      }
      if (notes > 0) {
        things.push(formatQuantity(notes, "note", "notes"));
      }
      return `${things.join(" and ")} waiting`;
    },
    lastSynced: "Last synced",
    // The last sync's result, under the time of the last successful one.
    synced: ({
      sent,
      notesSent,
      waiting,
    }: {
      readonly sent: number;
      readonly notesSent: number;
      readonly waiting: number;
    }): string => {
      const parts: string[] = ["Synced."];
      const things: string[] = [];
      if (sent > 0) {
        things.push(formatQuantity(sent, "checkmark", "checkmarks"));
      }
      if (notesSent > 0) {
        things.push(formatQuantity(notesSent, "note", "notes"));
      }
      if (things.length > 0) {
        parts.push(`Sent ${things.join(" and ")} to Zotero.`);
      }
      if (waiting === 1) {
        parts.push("1 change made during the sync waits for the next one.");
      } else if (waiting > 1) {
        parts.push(
          `${formatCount(waiting)} changes made during the sync wait for the next one.`,
        );
      }
      return parts.join(" ");
    },
    failed: ({
      sent,
      notesSent,
      waiting,
    }: {
      readonly sent: number;
      readonly notesSent: number;
      readonly waiting: number;
    }): string => {
      const parts: string[] = ["The last sync failed."];
      const things: string[] = [];
      if (sent > 0) {
        things.push(formatQuantity(sent, "checkmark", "checkmarks"));
      }
      if (notesSent > 0) {
        things.push(formatQuantity(notesSent, "note", "notes"));
      }
      if (things.length > 0) {
        parts.push(
          `Zotero confirmed ${things.join(" and ")} before it stopped.`,
        );
      }
      if (waiting > 0) {
        parts.push(
          `${formatQuantity(waiting, "change", "changes")} still waiting.`,
        );
      }
      return parts.join(" ");
    },
    skipped:
      "These works left the collection before their changes were sent, so the sync left them as they are in Zotero:",
    marksClosed:
      "Checkmarks can’t change until a sync succeeds. You can still read and search the references.",
    newTag: "Sync to show checkmarks for the new checkmark tag.",
    search: "Search references",
    noMatch: (text: string): string => `No reference matches “${text}”.`,
    empty: "This collection has no works yet. Add them in Zotero, then sync.",
    openInZotero: "Open in Zotero",
    openInZoteroFor: (entry: string): string => `Open in Zotero: ${entry}`,
    check: (entry: string): string => `Checkmark for ${entry}`,
    // A move or burial whose reference, or the one it went before, left
    // the passage, as a sync can make it.
    referenceGone:
      "That reference is no longer where it was. Reload the page to see the passage as it is now.",
    waiting: "Waiting to sync",
    // A reference's actions menu, and the section of the references
    // set aside with it.
    actions: (entry: string): string => `Actions for ${entry}`,
    bury: "Bury",
    unbury: "Unbury",
    buried: "Buried",
    count: (count: number): string =>
      formatQuantity(count, "reference", "references"),
  },
  // The Filter menu beside the search on a Zotero Collection passage's page,
  // and what it hides.
  filters: {
    open: "Filter",
    // The Filter button's name, with how many filters are on.
    openWith: (on: number): string => {
      if (on === 0) {
        return "Filter";
      }
      return `Filter, ${formatCount(on)} on`;
    },
    label: "Filter references",
    hideChecked: "Hide checked",
    withNotes: "Only with notes",
    uncheckedOrNotes: "Unchecked or with notes",
    clear: "Clear filters",
    hidden: (hidden: number, of: number): string =>
      `${formatCount(hidden)} of ${formatQuantity(of, "reference", "references")} hidden by filters.`,
    noMatch: "No references match these filters.",
  },
  // Notes on references: Zotero child notes, shown beside their entries.
  notes: {
    works: "Works Cited",
    heading: "Notes",
    // The rubric numeral that ties a note to its entry, as a screen reader
    // reads it.
    key: (numeral: string): string => `Note ${numeral}`,
    add: "Add a note",
    addFor: (entry: string): string => `Add a note to ${entry}`,
    edit: "Edit",
    editFor: (numeral: string): string => `Edit note ${numeral}`,
    field: (entry: string): string => `Note on ${entry}`,
    save: "Save note",
    saving: "Saving…",
    cancel: "Cancel",
    hint: "Saved notes wait for Sync, then go to Zotero.",
    inZotero: "in Zotero",
    waiting: "waiting to sync",
    formatted: "This note has formatting from Zotero. Edit it in Zotero.",
    closed:
      "Notes can’t change until a sync succeeds. You can still read them.",
    problem: "Write the note in 1 to 4000 characters.",
    failed: "The note couldn’t be saved. Try again.",
  },
  settings: {
    name: "Name",
    nameHint:
      "The passage takes its collection’s name until you give it another one.",
    collection: (name: string): string => `Collection: ${name}`,
    pending:
      "Sync or discard the waiting changes before you change the checkmark tag.",
    discard: "Discard waiting changes",
    discardConfirm: {
      title: "Discard waiting changes?",
      description:
        "The waiting checkmark changes and notes are dropped, and each reference shows its checkmarks and notes from the last sync. Zotero stays as it is.",
      confirm: "Discard",
      cancel: "Cancel",
    },
    discarded: "Waiting changes discarded.",
    remove: "Remove passage",
    removeConfirm: {
      title: "Remove this passage?",
      description:
        "The passage, its references and any waiting checkmark changes leave this grimoire. Your Zotero library stays as it is.",
      confirm: "Remove",
      cancel: "Cancel",
    },
    unavailable: "This passage is no longer available.",
  },
};

export { ZOTERO_COPY };
