import { type ComponentProps, createElement } from "react";
import { Icon } from "@/client/base/icon.tsx";
import type { PinTable } from "@/client/features/pins/pin-table.tsx";

const PIN_ROWS: ComponentProps<typeof PinTable<string>>["rows"] = [
  {
    id: "tasks",
    name: "Tasks",
    glyph: createElement(Icon, { name: "list-task" }),
    type: "Tasks",
    href: "/grimoires",
    shows: "Open tasks",
  },
  {
    id: "tallies",
    name: "Exercise",
    glyph: createElement(Icon, { name: "list-tally" }),
    type: "Tallies",
    dialog: "Ten press-ups today",
  },
  {
    id: "reading",
    name: "Reading",
    glyph: createElement(Icon, { name: "list-zotero-collection" }),
    type: "Zotero List",
    href: "/grimoires",
  },
];

export { PIN_ROWS };
