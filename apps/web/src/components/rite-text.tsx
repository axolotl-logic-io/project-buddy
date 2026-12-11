import type { JSX } from "react";
import { Icon } from "@/components/ui/icon.tsx";
import { Seal } from "@/components/ui/seal.tsx";
import { SectionLabel } from "@/components/ui/section-label.tsx";
import type { Rite } from "@/rites/rite.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";

// A placeholder, kept whole when a template is split around it.
const PLACEHOLDER = /(?<placeholder>\{(?:rite|scroll|list|text|user)\})/u;

const PLACEHOLDERS = ["rite", "scroll", "text", "user"] as const;

const PLACEHOLDER_STYLE =
  "rounded-control border border-rite-placeholder-line bg-rite-placeholder px-1 font-mono text-rite-token font-normal not-italic text-foreground";

// A rite's template with its placeholders distinguished from the text.
function RiteText({ text }: { readonly text: string }): JSX.Element {
  const parts: JSX.Element[] = [];
  let at = 0;
  for (const part of text.split(PLACEHOLDER)) {
    if (PLACEHOLDER.test(part)) {
      parts.push(
        <span className={PLACEHOLDER_STYLE} key={at}>
          {part}
        </span>,
      );
    } else if (part !== "") {
      parts.push(<span key={at}>{part}</span>);
    }
    at += part.length;
  }
  return <>{parts}</>;
}

// A rite's seal: a book for a built-in rite, or the initial of the user's
// own.
function RiteSeal({
  rite,
  faded = false,
}: {
  readonly faded?: boolean;
  readonly rite: Pick<Rite, "name" | "source">;
}): JSX.Element {
  let mark: JSX.Element | string = Array.from(rite.name)[0] ?? "";
  if (rite.source === "built-in") {
    mark = <Icon className="size-4" line="glyph" name="book" />;
  }
  let appearance = "";
  if (faded === true) {
    appearance = "opacity-60";
  }
  return <Seal className={appearance}>{mark}</Seal>;
}

// What each placeholder stands for in a performance.
function PlaceholderLegend(): JSX.Element {
  return (
    <section
      aria-label={GRIMOIRE_COPY.placeholders}
      className="flex min-w-0 flex-col gap-2 rounded-control border border-line border-dashed px-3.5 py-3"
    >
      <SectionLabel as="p">{GRIMOIRE_COPY.placeholders}</SectionLabel>
      <dl className="grid gap-x-5 gap-y-1.5 text-sm sm:grid-cols-2">
        {PLACEHOLDERS.map((key) => (
          <div
            className="flex min-w-0 flex-wrap items-baseline gap-2"
            key={key}
          >
            <dt>
              <span className={PLACEHOLDER_STYLE}>{`{${key}}`}</span>
            </dt>
            <dd className="text-muted">
              {GRIMOIRE_COPY.placeholderMeanings[key]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export { PlaceholderLegend, RiteSeal, RiteText };
