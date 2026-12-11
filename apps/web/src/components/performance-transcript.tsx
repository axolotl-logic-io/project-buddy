import type { JSX } from "react";
import { Markdown } from "@/components/markdown.tsx";
import type {
  Performance,
  PerformanceMessage,
} from "@/performances/performance-store.ts";
import { riteFirstMessage } from "@/rites/rite.ts";

// A message and the reply under it. The composer shows one the same way
// before the server saves it (performance-controls.tsx), so it takes the
// same room once the transcript holds it.
function TranscriptEntry({
  author,
  text,
  reply,
}: {
  readonly author: string;
  readonly text: string;
  readonly reply: string;
}): JSX.Element {
  return (
    <>
      <p className="font-semibold">{author}</p>
      <p className="whitespace-pre-wrap break-words">{text}</p>
      <Markdown text={reply} running={false} topHeadingLevel={3} />
    </>
  );
}

function PerformanceTranscript({
  performance,
  entries,
}: {
  readonly performance: Performance;
  readonly entries: readonly PerformanceMessage[];
}): JSX.Element {
  return (
    <div className="grid gap-3">
      <Markdown
        text={riteFirstMessage(performance.rite, {
          name: performance.listName,
        })}
        running={false}
        topHeadingLevel={3}
      />
      <ol className="grid gap-3 empty:hidden">
        {entries.map((entry) => (
          <li key={entry.id} className="grid min-w-0 gap-2">
            <TranscriptEntry
              author={entry.author}
              text={entry.text}
              reply={entry.reply}
            />
          </li>
        ))}
      </ol>
      {performance.closing !== null && <p>{performance.closing}</p>}
    </div>
  );
}

export { PerformanceTranscript, TranscriptEntry };
