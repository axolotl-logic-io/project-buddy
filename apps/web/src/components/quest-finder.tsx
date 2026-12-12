"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type JSX,
  type MouseEvent,
  use,
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { FinderSearch } from "@/components/finder-search.tsx";
import { takeLeftQuest } from "@/components/left-quest.ts";
import { useListChangeAction } from "@/components/list-changes.ts";
import { NewQuest } from "@/components/new-quest.tsx";
import {
  QuestStatusControls,
  QuestStatusFeedback,
} from "@/components/quest-status-controls.tsx";
import { StatusFeedbackContext } from "@/components/quest-status-feedback-context.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  FinderEmpty,
  FinderLink,
  FinderMeta,
  FinderResultTitle,
  FinderRow,
  FinderTag,
} from "@/components/ui/finder-results.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { Seal } from "@/components/ui/seal.tsx";
import { SectionLabel } from "@/components/ui/section-label.tsx";
import { TaskCheck } from "@/components/ui/task-check.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import type { ListItemId } from "@/lists/list-item.ts";
import type { FinderQuest } from "@/quests/quest-finder-entries.ts";
import type { FoundTask } from "@/tasks/task-search-store.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import {
  QUEST_MEMBERS_COPY,
  QUEST_SHARING_COPY,
} from "@/ui/copy/quest-members.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { QUEST_FINDER_COPY } from "@/ui/copy/quests.ts";

// How long typing pauses before the tasks are searched.
const SEARCH_DELAY_MS = 250;

// One task checked off or unchecked.
interface Check {
  readonly id: ListItemId;
  readonly done: boolean;
}

function checked(
  found: readonly FoundTask[],
  change: Check,
): readonly FoundTask[] {
  return found.map((task) => {
    if (task.id !== change.id) {
      return task;
    }
    return { ...task, done: change.done };
  });
}

// The user's own Life stays first in the quest index's activity order.
function isOwnLife({ quest }: FinderQuest): boolean {
  return quest.life && quest.sharing.kind !== "joined";
}

// The text with each place it holds the search marked. Matching ignores
// case, as the search does; text whose letters change length when
// lowercased is shown unmarked.
function Highlighted({
  text,
  search,
}: {
  readonly text: string;
  readonly search: string;
}): JSX.Element {
  const haystack = text.toLowerCase();
  const needle = search.toLowerCase();
  if (needle === "" || haystack.length !== text.length) {
    return <>{text}</>;
  }
  const parts: JSX.Element[] = [];
  let from = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    parts.push(<span key={`t${from}`}>{text.slice(from, at)}</span>);
    parts.push(
      <mark
        className="rounded-bar bg-search-hit px-px text-inherit"
        key={`m${at}`}
      >
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
    at = haystack.indexOf(needle, from);
  }
  parts.push(<span key={`t${from}`}>{text.slice(from)}</span>);
  return <>{parts}</>;
}

// A quest's seal: its name's initial, or a sun for Life.
function QuestSeal({ entry }: { readonly entry: FinderQuest }): JSX.Element {
  let mark: JSX.Element | string = entry.seal;
  if (entry.quest.life) {
    mark = <Icon className="size-3.5" line="glyph" name="sun" />;
  }
  return <Seal compact={true}>{mark}</Seal>;
}

function SharingTag({
  entry,
}: {
  readonly entry: FinderQuest;
}): JSX.Element | null {
  const mark = QUEST_SHARING_COPY.mark(entry.quest.sharing);
  if (mark === undefined) {
    return null;
  }
  return (
    <FinderTag>
      <Icon className="size-3" line="glyph" name="people" />
      {mark}
    </FinderTag>
  );
}

// The same compact quest row for browsing and search.
function QuestHit({
  entry,
  search,
}: {
  readonly entry: FinderQuest;
  readonly search: string;
}): JSX.Element {
  const { quest } = entry;
  const meta = [QUEST_FINDER_COPY.openTasks(entry.openTasks), entry.activity];
  if (quest.status !== "active") {
    meta.unshift(QUEST_STATUS_COPY.labels[quest.status]);
  }
  return (
    <FinderRow compact={true}>
      <QuestSeal entry={entry} />
      <div className="min-w-0">
        <FinderResultTitle>
          <FinderLink compact={true} href={`/quests/${quest.id}`}>
            <Highlighted search={search} text={quest.name} />
          </FinderLink>
          {isOwnLife(entry) && (
            <span
              aria-label={QUEST_FINDER_COPY.pinned}
              className="inline-flex text-muted"
              role="img"
            >
              <Icon className="size-3" line="glyph" name="pin" />
            </span>
          )}
          {entry.runningRite !== undefined && (
            <span className="text-(color:--rubric) inline-flex items-center gap-1.5 font-bold text-xs before:size-1.75 before:rounded-full before:bg-(--rubric) before:ring-3 before:ring-rubric/20">
              {QUEST_FINDER_COPY.running(entry.runningRite)}
            </span>
          )}
          <SharingTag entry={entry} />
          {entry.resting === true && (
            <SectionLabel>{QUEST_FINDER_COPY.resting}</SectionLabel>
          )}
        </FinderResultTitle>
        <FinderMeta>{meta.join(" · ")}</FinderMeta>
      </div>
      <Icon className="text-muted" name="chevron-right" />
      {search === "" && quest.status !== "active" && (
        <div className="relative z-10 col-start-2 col-end-4 justify-self-start">
          <QuestStatusControls quest={quest} />
        </div>
      )}
    </FinderRow>
  );
}

// A task whose text holds the search, checked off or unchecked where it
// is found, with its quest beneath it and a link to that quest.
function TaskHit({
  task,
  search,
  busy,
  onCheck,
}: {
  readonly task: FoundTask;
  readonly search: string;
  readonly busy: boolean;
  readonly onCheck: (change: Check) => void;
}): JSX.Element {
  const toggle = useCallback((): void => {
    onCheck({ id: task.id, done: !task.done });
  }, [onCheck, task.id, task.done]);
  const checkId = useId();
  const { repeats } = task;
  let where = task.quest.name;
  let repeatLabel: string | undefined;
  if (repeats !== undefined) {
    repeatLabel = CADENCE_COPY.repeats(repeats.cadence);
    if (repeats.streak > 0) {
      where = `${where} · ${CADENCE_COPY.streak(repeats.cadence, repeats.streak)}`;
    }
  }
  return (
    <li
      className="group/task-hit grid min-w-0 grid-cols-control-row items-center gap-x-1 border-line/35 border-b pe-2 last:border-b-0"
      data-done={task.done}
    >
      <label
        className="col-span-2 grid cursor-pointer grid-cols-subgrid items-center"
        htmlFor={checkId}
      >
        <TaskCheck
          disabled={busy}
          checked={task.done}
          id={checkId}
          onChange={toggle}
        />
        <span className="wrap-anywhere min-w-0 pt-1 text-sm group-data-[done=true]/task-hit:text-muted group-data-[done=true]/task-hit:line-through">
          <Highlighted search={search} text={task.text} />
        </span>
      </label>
      <p className="wrap-anywhere col-start-2 row-start-2 -mt-1.5 flex min-w-0 items-center gap-1.5 pb-2 text-muted text-xs">
        {repeatLabel !== undefined && (
          <span aria-label={repeatLabel} role="img">
            <Icon className="size-3" line="glyph" name="repeat" />
          </span>
        )}
        {task.quest.shared === true && (
          <Icon className="size-3" line="glyph" name="people" />
        )}
        {where}
      </p>
      <Link
        aria-label={QUEST_FINDER_COPY.openTaskLabel(task.quest.name)}
        className="col-start-3 row-span-2 row-start-1 flex min-h-(--target-size) items-center gap-1 rounded-control px-1 text-muted text-xs hover:text-foreground"
        href={`/quests/${task.quest.id}`}
      >
        {QUEST_FINDER_COPY.openTask}
        <Icon name="chevron-right" />
      </Link>
    </li>
  );
}

function TaskHits({
  found,
  search,
}: {
  readonly found: readonly FoundTask[];
  readonly search: string;
}): JSX.Element {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const browsing = search === "";
  const [shown, showCheck] = useOptimistic(found, checked);
  const [earlierShown, setEarlierShown] = useState<boolean>(false);
  const { run, historyAction, busy, status, problem } = useListChangeAction();
  const onCheck = useCallback(
    (change: Check): void => {
      const task = found.find(({ id }) => id === change.id);
      if (busy || task === undefined) {
        return;
      }
      const check = {
        kind: "check",
        id: task.id,
        checkedOff: change.done,
      } as const;
      if (browsing) {
        headingRef.current?.focus({ preventScroll: true });
      }
      reportAsyncEventFailure(
        run(
          { questId: task.quest.id, listId: task.listId, change: check },
          {
            savedStatus: LISTS_COPY.changed(check, "task"),
            show: (): void => {
              showCheck(change);
            },
          },
        ),
      );
    },
    [browsing, busy, found, run, showCheck],
  );
  const reverse = useCallback((): void => {
    noticeRef.current?.focus({ preventScroll: true });
    reportAsyncEventFailure(historyAction?.run());
  }, [historyAction]);
  const toggleEarlier = useCallback((): void => {
    setEarlierShown((before) => !before);
  }, []);
  const current = shown.filter((task) => !task.earlier);
  const earlier = shown.filter((task) => task.earlier);
  const open = current.filter(({ done }) => !done).length;
  let listed: readonly FoundTask[] = current;
  if (earlierShown) {
    listed = shown;
  }
  let title: string = QUEST_FINDER_COPY.tasksHeading;
  let counts = QUEST_FINDER_COPY.taskCounts(open, current.length - open);
  let empty: string = QUEST_FINDER_COPY.noTasks;
  if (browsing) {
    listed = current.filter(({ done }) => !done);
    title = QUEST_FINDER_COPY.openTasksHeading;
    counts = formatCount(listed.length);
    empty = QUEST_FINDER_COPY.noOpenTasks;
  }
  let earlierLabel = QUEST_FINDER_COPY.showEarlier(earlier.length);
  if (earlierShown) {
    earlierLabel = QUEST_FINDER_COPY.hideEarlier;
  }
  return (
    <section aria-labelledby={headingId}>
      <h2
        className="flex items-baseline gap-2 border-line border-b px-2 pb-1.5 [&_small]:font-body [&_small]:font-normal [&_small]:text-muted [&_small]:text-xs"
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
      >
        <SectionLabel>{title}</SectionLabel> <small>{counts}</small>
      </h2>
      <NoticeSlot>
        {problem !== undefined && <Alert>{problem}</Alert>}
        <FormStatus
          ref={noticeRef}
          tabIndex={-1}
          actions={
            historyAction !== undefined && (
              <Button disabled={busy} onClick={reverse} variant="secondary">
                {LISTS_COPY[historyAction.kind]}
              </Button>
            )
          }
        >
          {status}
        </FormStatus>
      </NoticeSlot>
      {listed.length === 0 && <FinderEmpty>{empty}</FinderEmpty>}
      {listed.length > 0 && (
        <ul className="flex min-w-0 flex-col group-aria-busy/finder:opacity-70">
          {listed.map((task) => (
            <TaskHit
              busy={browsing && busy}
              key={task.id}
              onCheck={onCheck}
              search={search}
              task={task}
            />
          ))}
        </ul>
      )}
      {!browsing && earlier.length > 0 && (
        <button
          aria-expanded={earlierShown}
          className="min-h-(--target-size) px-2 text-finder-meta text-muted underline underline-offset-3 hover:text-foreground"
          onClick={toggleEarlier}
          type="button"
        >
          {earlierLabel}
        </button>
      )}
    </section>
  );
}

function FinderResults({
  quests,
  found,
  search,
  taskSearch,
  busy,
  allQuests,
}: {
  readonly quests: readonly FinderQuest[];
  readonly found: readonly FoundTask[];
  readonly search: string;
  readonly taskSearch: string;
  readonly busy: boolean;
  readonly allQuests: boolean;
}): JSX.Element {
  const headingId = useId();
  const browsing = search === "";
  const available = browsing && !allQuests;
  const needle = search.toLowerCase();
  let empty: string = QUEST_FINDER_COPY.noQuests;
  if (available) {
    empty = QUEST_FINDER_COPY.noOpenQuests;
  }
  const matches = quests.filter(({ quest, openTasks }) => {
    if (available) {
      return quest.status === "active" && openTasks > 0;
    }
    return quest.name.toLowerCase().includes(needle);
  });
  const hits = [
    ...matches.filter(isOwnLife),
    ...matches.filter((entry) => !isOwnLife(entry)),
  ];
  return (
    <div aria-busy={busy} className="group/finder flex min-w-0 flex-col gap-4">
      {!browsing && <Heading>{QUEST_FINDER_COPY.searchResults}</Heading>}
      <div className="flex flex-wrap items-start gap-4 [&>section]:min-w-0 [&>section]:max-w-full [&>section]:grow [&>section]:basis-max-content">
        <section aria-labelledby={headingId}>
          <h2
            className="flex items-baseline gap-2 border-line border-b px-2 pb-1.5 [&_small]:font-body [&_small]:font-normal [&_small]:text-muted [&_small]:text-xs"
            id={headingId}
          >
            <SectionLabel>{QUEST_FINDER_COPY.questsHeading}</SectionLabel>{" "}
            <small>{formatCount(hits.length)}</small>
          </h2>
          {hits.length === 0 && <FinderEmpty>{empty}</FinderEmpty>}
          {hits.length > 0 && (
            <ul className="flex min-w-0 flex-col group-aria-busy/finder:opacity-70">
              {hits.map((entry) => (
                <QuestHit entry={entry} key={entry.quest.id} search={search} />
              ))}
            </ul>
          )}
        </section>
        {(!browsing || available) && (
          <TaskHits found={found} key={taskSearch} search={taskSearch} />
        )}
      </div>
    </div>
  );
}

// Names, once, the quest the user just left, in the status line Quests
// keeps for its feedback, which takes focus.
function LeftQuestStatus(): null {
  const publish = use(StatusFeedbackContext);
  useEffect(() => {
    const name = takeLeftQuest();
    if (name !== undefined) {
      publish?.({ kind: "saved", message: QUEST_MEMBERS_COPY.left(name) });
    }
  }, [publish]);
  return null;
}

// Quests' finder keeps the browse view and search in the address.
function QuestFinder({
  quests,
  allQuests: initialAllQuests,
  search,
  found,
}: {
  readonly quests: readonly FinderQuest[];
  readonly allQuests: boolean;
  // The search the tasks were found for.
  readonly search: string;
  readonly found: readonly FoundTask[];
}): JSX.Element {
  const router = useRouter();
  const [query, setQuery] = useState(search);
  const [allQuests, setAllQuests] = useState<boolean>(initialAllQuests);
  const selectView = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      const all = event.currentTarget.value === "all";
      const url = new URL(globalThis.location.href);
      url.searchParams.delete("status");
      if (all) {
        url.searchParams.set("view", "all");
      } else {
        url.searchParams.delete("view");
      }
      globalThis.history.replaceState(null, "", url);
      setAllQuests(all);
      setQuery("");
    },
    [],
  );
  const [busy, startSearch] = useTransition();
  const trimmed = query.trim();
  useEffect(() => {
    if (trimmed === search) {
      return;
    }
    const timer = setTimeout(() => {
      const url = new URL(globalThis.location.href);
      if (trimmed === "") {
        url.searchParams.delete("q");
      } else {
        url.searchParams.set("q", trimmed);
      }
      startSearch(() => {
        router.replace(`${url.pathname}${url.search}`, { scroll: false });
      });
    }, SEARCH_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [router, search, trimmed]);
  return (
    <QuestStatusFeedback>
      <LeftQuestStatus />
      <div className="flex min-w-0 flex-col gap-3.5">
        <div className="mx-auto flex w-full min-w-0 max-w-finder flex-col gap-2">
          <FinderSearch
            label={QUEST_FINDER_COPY.searchLabel}
            onValueChange={setQuery}
            placeholder={QUEST_FINDER_COPY.searchPlaceholder}
            value={query}
          />
          <div className="flex flex-wrap items-end gap-2">
            <fieldset
              className="flex flex-wrap gap-2"
              aria-label={QUEST_FINDER_COPY.viewsLabel}
            >
              <Button
                aria-pressed={trimmed === "" && !allQuests}
                onClick={selectView}
                variant="secondary"
              >
                {QUEST_FINDER_COPY.tasksAvailable}
              </Button>
              <Button
                aria-pressed={trimmed === "" && allQuests}
                onClick={selectView}
                value="all"
                variant="secondary"
              >
                {QUEST_FINDER_COPY.allQuests}
              </Button>
            </fieldset>
            <NewQuest />
          </div>
        </div>
        <FinderResults
          allQuests={allQuests}
          busy={busy || trimmed !== search}
          found={found}
          quests={quests}
          search={trimmed}
          taskSearch={search}
        />
      </div>
    </QuestStatusFeedback>
  );
}

export { QuestFinder };
