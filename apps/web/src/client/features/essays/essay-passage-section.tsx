"use client";

import type { Route } from "next";
import type { JSX } from "react";
import { PinnedPassageCard } from "@/client/shared/ui/pinned-card.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { outlineSummary } from "@/shared/domain/essays/outline.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import type { PinChanger } from "@/shared/presentation/passages/passage-summary.ts";

// The sections' names, each keyed by its name and how many sections before it
// share that name, as names can repeat.
function keyedSections(
  sections: readonly string[],
): { readonly key: string; readonly section: string }[] {
  const seen = new Map<string, number>();
  return sections.map((section) => {
    const before = seen.get(section) ?? 0;
    seen.set(section, before + 1);
    return { key: `${before}:${section}`, section };
  });
}

// A pinned essay on the quest's Overview: its heading row, with its word
// count, and the names of its outline's top sections, in order.
function EssayPassageSection({
  list,
  href,
  essay,
  onPin,
}: {
  readonly list: Passage;
  readonly href: Route;
  readonly essay: ReturnType<typeof outlineSummary>;
  readonly onPin: PinChanger;
}): JSX.Element {
  return (
    <PinnedPassageCard
      list={list}
      href={href}
      size={ESSAY_COPY.words(essay.words)}
      onPin={onPin}
    >
      {essay.sections.length > 0 && (
        <ol
          aria-label={GRIMOIRE_OVERVIEW_COPY.pinned.sections}
          className="wrap-anywhere list-decimal space-y-1 py-2 ps-6 text-muted text-sm marker:text-muted"
        >
          {keyedSections(essay.sections).map(({ key, section }) => (
            <li key={key}>{section}</li>
          ))}
        </ol>
      )}
    </PinnedPassageCard>
  );
}

export { EssayPassageSection };
