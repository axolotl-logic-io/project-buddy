import type { JSX } from "react";

// Reserve the finder’s width while its results load.
export default function QuestListLayout({
  children,
}: LayoutProps<"/quests">): JSX.Element {
  return <div className="page-column page-frame-quests">{children}</div>;
}
