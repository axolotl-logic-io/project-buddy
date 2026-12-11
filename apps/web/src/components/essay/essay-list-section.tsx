"use client";

import type { Route } from "next";
import type { JSX } from "react";
import type { PinChanger } from "@/components/folio-list.ts";
import { PinnedListCard } from "@/components/pinned-list-card.tsx";
import type { outlineSummary } from "@/essays/outline.ts";
import type { List } from "@/lists/list-store.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

// The topics' names, each keyed by its name and how many topics before it
// share that name, as names can repeat.
function keyedTopics(
  topics: readonly string[],
): { readonly key: string; readonly topic: string }[] {
  const seen = new Map<string, number>();
  return topics.map((topic) => {
    const before = seen.get(topic) ?? 0;
    seen.set(topic, before + 1);
    return { key: `${before}:${topic}`, topic };
  });
}

// A pinned essay on the quest's Overview: its heading row, with its word
// count, and the names of its outline's top topics, in order.
function EssayListSection({
  list,
  href,
  essay,
  onPin,
}: {
  readonly list: List;
  readonly href: Route;
  readonly essay: ReturnType<typeof outlineSummary>;
  readonly onPin: PinChanger;
}): JSX.Element {
  return (
    <PinnedListCard
      className="essay-summary"
      list={list}
      href={href}
      size={ESSAY_COPY.words(essay.words)}
      onPin={onPin}
    >
      {essay.topics.length > 0 && (
        <ol
          aria-label={QUEST_OVERVIEW_COPY.pinned.topics}
          className="wrap-anywhere list-decimal space-y-1 py-2 ps-6 text-muted text-sm marker:text-muted"
        >
          {keyedTopics(essay.topics).map(({ key, topic }) => (
            <li key={key}>{topic}</li>
          ))}
        </ol>
      )}
    </PinnedListCard>
  );
}

export { EssayListSection };
