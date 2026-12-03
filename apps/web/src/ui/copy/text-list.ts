import { formatCount } from "./count.ts";

const TEXT_LIST_COPY = {
  entry: "Reply",
  add: "Add reply",
  save: "Save reply",
  cancel: "Cancel reply",
  edit: "Edit reply",
  remove: "Remove reply",
  actions: (text: string): string => `Actions for “${text}”`,
  // The marks before a reply: its place, when the order matters, or a bullet.
  number: (place: number): string => `${formatCount(place)}.`,
  bullet: "•",
  invalid: (max: number): string =>
    `Use 1 to ${formatCount(max)} characters for each reply.`,
};

export { TEXT_LIST_COPY };
