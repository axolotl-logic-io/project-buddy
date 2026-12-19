import type { JSX, ReactNode } from "react";
import type { WorksCitedEntry } from "@/shared/domain/zotero/zotero.ts";

// A Works Cited entry as MLA sets it: its titles in italics, wrapping
// anywhere a long address needs to, and anything that follows its last
// word, such as the numerals of its notes.
function WorksCitedText({
  entry,
  hanging = true,
  children,
}: {
  readonly entry: WorksCitedEntry;
  readonly hanging?: boolean;
  readonly children?: ReactNode;
}): JSX.Element {
  let layout = "block wrap-anywhere";
  if (hanging === true) {
    layout += " ps-bibliography indent-bibliography";
  }
  return (
    <span className={layout}>
      {entry.map((run, index) => {
        const key = `${index}-${run.text}`;
        if (run.italic) {
          return <i key={key}>{run.text}</i>;
        }
        return <span key={key}>{run.text}</span>;
      })}
      {children}
    </span>
  );
}

export { WorksCitedText };
