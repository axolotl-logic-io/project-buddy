import {
  ArchiveRestore,
  ListChecks,
  Pencil,
  Repeat,
  Settings,
  Shovel,
  Split,
} from "lucide-react";
import type { JSX } from "react";

// The outline each icon draws on a 16 by 16 grid.
interface IconPaths {
  readonly stroke: string;
  readonly lineJoin?: "miter" | "round" | "bevel";
  // Whether the outline's closed shapes are filled with the text colour.
  readonly filled?: boolean;
}

const ICON_PATHS = {
  // A circle with an exclamation mark, for something that went wrong.
  alert: {
    stroke:
      "M8 1.75a6.25 6.25 0 1 1 0 12.5 6.25 6.25 0 0 1 0-12.5zM8 4.75v3.75M8 11.25v.01",
  },
  grip: {
    stroke: "M5.5 3h.01M10.5 3h.01M5.5 8h.01M10.5 8h.01M5.5 13h.01M10.5 13h.01",
  },
  // A checkmark for confirming an edit.
  check: { stroke: "M3 8l3 3 7-7" },
  // A funnel, for the filters that narrow a list.
  filter: { stroke: "M2.5 3h11L9.25 8.25v4.25l-2.5 1.25v-5.5z" },
  // Arrows for moving an item up or down a list, such as Tasks.
  // A left-pointing arrow, back to where a page sits.
  "move-item": { stroke: "M2.5 8h8M8 5l3 3-3 3M13.5 2.5v11" },
  "arrow-left": { stroke: "M13 8H3M7 4 3 8l4 4" },
  // An open book, for the manual's sections.
  book: {
    stroke:
      "M8 4C6.5 3 4.5 2.75 2 3v9.5c2.5-.25 4.5 0 6 1 1.5-1 3.5-1.25 6-1V3c-2.5-.25-4.5 0-6 1zM8 4v9.5",
  },
  // A downward chevron, for a list or a section that opens.
  "chevron-up": { stroke: "m4 10 4-4 4 4" },
  "chevron-down": { stroke: "m4 6 4 4 4-4" },
  "chevron-right": { stroke: "m6 4 4 4-4 4" },
  // A left-pointing chevron, back to the page above.
  "chevron-left": { stroke: "m10 4-4 4 4 4" },
  // A cross, for closing a panel.
  close: { stroke: "M4 4l8 8M12 4l-8 8" },
  // A flag on its pole, for completed quests.
  flag: { stroke: "M3.5 14V2.5M3.5 3h8.5l-2.25 3 2.25 3H3.5" },
  // A page with a panel docked on its right, for the quest panel.
  sidebar: { stroke: "M2 2.5h12v11H2zM10 2.5v11" },
  // The mirror image, a page with a panel docked on its left, for the site
  // panel, with lines standing for the links in it.
  "site-panel": { stroke: "M2 2.5h12v11H2zM6 2.5v11M3.5 5h1M3.5 7h1" },
  // Three dots, for additional actions.
  more: { stroke: "M3 8h.01M8 8h.01M13 8h.01" },
  // A four-pointed star, for a highlight.
  sparkle: {
    stroke:
      "M8 2c.5 3 1.5 4.5 5 6-3.5 1.5-4.5 3-5 6-.5-3-1.5-4.5-5-6 3.5-1.5 4.5-3 5-6z",
  },
  // A heart, for health.
  heart: {
    stroke:
      "M8 13.5S2.5 10.2 2.5 6.4A2.9 2.9 0 0 1 8 5a2.9 2.9 0 0 1 5.5 1.4C13.5 10.2 8 13.5 8 13.5z",
  },
  // An hourglass, for the Timer panel.
  hourglass: {
    stroke:
      "M4 2h8M4 14h8M5 2v2c0 2 3 3 3 4s-3 2-3 4v2m6-12v2c0 2-3 3-3 4s3 2 3 4v2",
  },
  plus: { stroke: "M8 3v10M3 8h10" },
  // Two chain links, for copying a link.
  link: {
    stroke:
      "M6.75 9.25a2.5 2.5 0 0 0 3.5 0l2.5-2.5a2.5 2.5 0 0 0-3.5-3.5l-.75.75M9.25 6.75a2.5 2.5 0 0 0-3.5 0l-2.5 2.5a2.5 2.5 0 0 0 3.5 3.5l.75-.75",
  },
  // A screen on a stand, for streaming.
  screen: { stroke: "M2 3h12v8H2zM5.5 13.5h5M8 11v2.5" },
  // The kinds of list, on New list's tiles: a checked box for Tasks, a
  // bulleted list for Items, a pen for Notes, tally marks for Tallies and
  // a calendar leaf for Dates and a written page for a Zotero Collection.
  "list-task": { stroke: "M2.5 2.5h11v11h-11zM5 8l2 2 4-4" },
  "blank-page": { stroke: "M3 2.5h7l3 3v8H3zM10 2.5v3h3" },
  "list-plain": {
    stroke: "M5.5 4h8M5.5 8h8M5.5 12h8M2.75 4h.01M2.75 8h.01M2.75 12h.01",
  },
  "list-quick-note": {
    stroke: "M3 13l.8-3.2L10.6 3 13 5.4l-6.8 6.8zM9.2 4.4l2.4 2.4",
  },
  "list-tally": {
    stroke: "M3.5 3v10M6.25 3v10M9 3v10M11.75 3v10M2 10.5l11.5-5.5",
  },
  "list-date": {
    stroke: "M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3",
  },
  topic: {
    stroke:
      "M11 4C9 1 4 3 5 6c.5 1.5 4 2 5 3s1 2-1 3m-4 0c2 3 7 1 6-2-.5-1.5-4-2-5-3S5 5 7 4",
  },
  "list-essay": { stroke: "M10 3H6a3 3 0 0 0 0 6h1m0-6v10m3-10v10m0-10h3" },
  "list-zotero-collection": {
    stroke: "M3 2.5h7.5L13 5v8.5H3zM5.5 6.5h5M5.5 9h5M5.5 11.5h3",
  },
  // A pushpin, for a list to pin to the quest's Overview, and filled, for a
  // pinned list.
  pin: {
    stroke:
      "M5.5 1.75h5l-.75 1.25v3.25L12 8.75V10H4V8.75l2.25-2.5V3zM8 10v4.25",
  },
  pinned: {
    stroke:
      "M5.5 1.75h5l-.75 1.25v3.25L12 8.75V10H4V8.75l2.25-2.5V3zM8 10v4.25",
    filled: true,
  },
  // A lit candle, for performing a rite.
  candle: {
    stroke:
      "M8 1.5c1.1 1.3 1.5 2.2 1.5 3a1.5 1.5 0 0 1-3 0c0-.8.4-1.7 1.5-3zM6 8h4v6H6zM4 14h8",
  },
  // A magnifying glass, for finding something.
  search: {
    stroke: "M7 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zM10.5 10.5l3 3",
  },
  // Two people, for a quest shared with others.
  people: {
    stroke:
      "M6 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM2.5 13c0-2 1.5-3.5 3.5-3.5S9.5 11 9.5 13M11 7.5a1.6 1.6 0 1 0 0-3.2M11.5 9.6c1.3.3 2 1.5 2 3.4",
  },
  // A bin, for deleting something.
  trash: { stroke: "M2.5 4h11M6 4V2.5h4V4M4 4l.75 9.5h6.5L12 4" },
  // A sun, for starting the day.
  sun: {
    stroke:
      "M8 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M12.95 3.05l-1.06 1.06M4.11 11.89l-1.06 1.06",
  },
  // Two crossed swords, for fights.
  swords: {
    stroke:
      "M3 2.5l8 8M9.5 12 12 9.5M11.25 11.25l2.25 2.25M13 2.5l-8 8M4 9.5 6.5 12M4.75 11.25 2.5 13.5",
  },
  // A compass rose, for quests.
  compass: {
    stroke:
      "M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM10.75 5.25 9 9l-3.75 1.75L7 7z",
  },
} as const;

// Shared symbols for Tasks and editing controls: a shovel buries a
// Zotero reference, and a box opening unburies it.
const PLACE_ICONS = {
  bury: Shovel,
  unbury: ArchiveRestore,
  checklist: ListChecks,
  pencil: Pencil,
  repeat: Repeat,
  settings: Settings,
  split: Split,
} as const;

type PlaceIconName = keyof typeof PLACE_ICONS;

function isPlaceIcon(name: IconName): name is PlaceIconName {
  return Object.hasOwn(PLACE_ICONS, name);
}

type IconName = keyof typeof ICON_PATHS | keyof typeof PLACE_ICONS;

const ICON_SIZES = {
  text: "size-4 in-button-icon:size-4.5",
  banner: "size-3 sm:size-4",
  panel: "size-7",
  tile: "size-4.5",
  choice: "size-6",
};

// A small line icon in the text colour around it, as tall as a line of that
// text, so it lines up with the first line beside it however many lines
// wrap. It is
// decoration: the words beside it carry the meaning, so assistive
// technology skips it. className adds layout utilities, such as a position
// or a turn.
function Icon({
  name,
  className = "",
  line = "text",
  size = "text",
}: {
  readonly name: IconName;
  readonly className?: string;
  readonly line?: "text" | "glyph";
  readonly size?: keyof typeof ICON_SIZES;
}): JSX.Element {
  let box = "h-lh";
  if (line === "glyph") {
    box = "";
  }
  const glyph = ICON_SIZES[size];
  let drawing: JSX.Element;
  if (isPlaceIcon(name)) {
    const LibraryIcon = PLACE_ICONS[name];
    drawing = (
      <LibraryIcon aria-hidden="true" className={glyph} focusable="false" />
    );
  } else {
    const paths: IconPaths = ICON_PATHS[name];
    let fill = "none";
    if (paths.filled === true) {
      fill = "currentColor";
    }
    drawing = (
      <svg
        aria-hidden="true"
        className={glyph}
        fill={fill}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
        viewBox="0 0 16 16"
      >
        <path d={paths.stroke} strokeLinejoin={paths.lineJoin} />
      </svg>
    );
  }
  return (
    <span
      className={`icon flex shrink-0 items-center ${box} ${className}`}
      data-icon=""
    >
      {drawing}
    </span>
  );
}

export { Icon };
