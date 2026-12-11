import type { Route } from "next";
import { redirect } from "next/navigation";
import type { JSX, ReactNode } from "react";
import { z } from "zod";
import type { User } from "@/accounts/users-store.ts";
import { requireUser } from "@/auth/current-user.ts";
import { EssayPage } from "@/components/essay/essay-page.tsx";
import { ExportPage } from "@/components/essay/export-page.tsx";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import { ListItemNotes } from "@/components/list-item-notes.tsx";
import {
  ItemNotesUnavailable,
  ListItemPage,
} from "@/components/list-item-page.tsx";
import { ListPage } from "@/components/list-page.tsx";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { PerformanceTranscript } from "@/components/performance-transcript.tsx";
import { QuestFolio } from "@/components/quest-folio.tsx";
import { QuestMembers } from "@/components/quest-members.tsx";
import { QuestPanel } from "@/components/quest-panel.tsx";
import { QuestSharingMark } from "@/components/quest-sharing-mark.tsx";
import { QuestSidePanel } from "@/components/quest-side-panel.tsx";
import {
  PerformanceStarts,
  RunningPerformance,
} from "@/components/running-performance.tsx";
import { Notice } from "@/components/ui/form-message.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { ZoteroListPage } from "@/components/zotero/zotero-list-page.tsx";
import { ZoteroSetupPanel } from "@/components/zotero/zotero-setup.tsx";
import { AppError } from "@/errors/app-error.ts";
import {
  type EssayAddress,
  readEssayExport,
  readEssayOutline,
  readParagraphEditor,
} from "@/essays/essay-store.ts";
import { readEssayTools } from "@/essays/essay-word-store.ts";
import { outlineSummary } from "@/essays/outline.ts";
import {
  type ParagraphTarget,
  parseParagraphTarget,
} from "@/essays/paragraph.ts";
import { readActivityNow } from "@/health/health-store.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { readQuestToday } from "@/lists/date-store.ts";
import {
  ITEM_LIST_TYPE,
  LIST_ID,
  type ListId,
  type ListType,
} from "@/lists/list.ts";
import { LIST_ITEM_ID, type ListItemId } from "@/lists/list-item.ts";
import { readListItemNotes } from "@/lists/list-item-note-store.ts";
import { readListItem, readListItemsNow } from "@/lists/list-item-store.ts";
import { type MoveQuest, readMoveQuests } from "@/lists/list-move-choices.ts";
import { listPath } from "@/lists/list-path.ts";
import { readListPins } from "@/lists/list-pin-store.ts";
import { type List, readLists } from "@/lists/list-store.ts";
import {
  listPerformances,
  type Performance,
  readPerformanceMessages,
} from "@/performances/performance-store.ts";
import { listQuestPeople } from "@/quests/membership-store.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import type { Rite } from "@/rites/rite.ts";
import { listRites } from "@/rites/rite-store.ts";
import { readTaskHistoryNow } from "@/streaks/streak-store.ts";
import type { LocalDate, TaskHistory } from "@/streaks/streaks.ts";
import { readQuestTallies } from "@/tallies/tally-store.ts";
import { LIST_ITEM_NOTES_COPY } from "@/ui/copy/list-item-notes.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { readZoteroSetup } from "@/zotero/zotero-connection.ts";
import {
  readZoteroLists,
  type ZoteroList,
} from "@/zotero/zotero-list-store.ts";
import { QuestNotFound } from "./quest-not-found.tsx";

const SECTION = z.enum(["members", "zotero"]);
// What Zotero answered when it sent the owner back to setup or a list.
const ZOTERO_OUTCOME = z.enum(["connected", "failed"]);
// A link to a quest fight opens the quest panel on its Fight tab.
const PANEL_FIGHT = z.literal("fight");
type Section = z.infer<typeof SECTION>;

// Key a new paragraph's editor by its anchor so each new place starts fresh.
function newParagraphKey(essayId: ListId, target: ParagraphTarget): string {
  if ("id" in target) {
    return `new:${essayId}:`;
  }
  return `new:${essayId}:${target.after ?? ""}:${target.inside ?? ""}`;
}

function sectionPath(id: QuestId, section?: Section | ListId): Route {
  if (section === undefined) {
    return `/quests/${id}`;
  }
  return `/quests/${id}?section=${section}`;
}

// The rites the viewer may start a performance with from a list: none
// while a performance runs, or when they haven't turned on Rites.
async function performableRites(
  viewer: User,
  performing: boolean,
): Promise<Rite[] | undefined> {
  if (performing || !viewer.ritesEnabled) {
    return;
  }
  return await listRites(viewer.id);
}

// The quest's overview: its title, status and summary, then the pinned
// lists and the All lists table.
// While a performance runs it comes after them, and the pinned lists have
// no rite button, so starting one adds it where nothing follows it to
// move.
async function overviewOf({
  user,
  quest,
  lists,
  history,
  runningContent,
  moveQuests,
  rites,
  zoteroLists,
  newListZotero,
  today,
}: {
  readonly user: User["id"];
  readonly quest: Quest;
  readonly lists: readonly List[];
  readonly history: TaskHistory | undefined;
  readonly runningContent: ReactNode;
  readonly moveQuests: readonly MoveQuest[];
  readonly rites: Promise<Rite[] | undefined>;
  readonly zoteroLists: readonly ZoteroList[];
  readonly newListZotero: NewListZotero | undefined;
  readonly today: LocalDate | undefined;
}): Promise<JSX.Element> {
  let talliesRead: ReturnType<typeof readQuestTallies> | undefined;
  if (lists.some(({ type }) => type === "tally")) {
    talliesRead = readQuestTallies(user, quest.id);
  }
  const [contents, sectionRites, tallies, essays, pins] = await Promise.all([
    Promise.all(
      lists.map(async ({ id, type }) => {
        if (!ITEM_LIST_TYPE.safeParse(type).success) {
          return [];
        }
        return await readListItemsNow(user, quest.id, id);
      }),
    ),
    rites,
    talliesRead,
    Promise.all(
      lists.map(
        async ({
          id,
          type,
        }): Promise<ReturnType<typeof outlineSummary> | undefined> => {
          if (type !== "essay") {
            return;
          }
          return outlineSummary(
            (await readEssayOutline(user, quest.id, id)).nodes,
          );
        },
      ),
    ),
    readListPins(user, quest.id),
  ]);
  return (
    <PageWorkspace inset="quest">
      <header className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Heading size="folio">{quest.name}</Heading>
          <p className="flex flex-wrap items-center gap-2 text-muted text-sm">
            <span className="inline-flex items-center gap-2 rounded-action border border-line/60 bg-secondary-surface px-2 py-0.5 text-foreground before:size-1 before:rotate-45 before:bg-primary">
              {QUEST_STATUS_COPY.labels[quest.status]}
            </span>
            {quest.sharing.kind === "private" && (
              <span>{QUEST_OVERVIEW_COPY.private}</span>
            )}
            <QuestSharingMark sharing={quest.sharing} />
          </p>
        </div>
        {quest.startingContext !== undefined &&
          quest.startingContext !== "" && (
            <p className="wrap-anywhere mt-2 max-w-prose whitespace-pre-line text-muted">
              {quest.startingContext}
            </p>
          )}
      </header>
      {quest.status !== "active" && (
        <Notice>{QUEST_STATUS_COPY.effects}</Notice>
      )}
      <QuestFolio
        moveQuests={moveQuests}
        questId={quest.id}
        pins={pins}
        lists={lists
          .map((list, index) => ({
            list,
            essay: essays[index],
            contents: contents[index] ?? [],
            href: sectionPath(quest.id, list.id),
            zotero: zoteroLists.find(({ list: { id } }) => id === list.id),
          }))
          .sort(
            (left, right) =>
              Number(left.list.type === "essay") -
              Number(right.list.type === "essay"),
          )}
        history={history}
        tallies={tallies}
        rites={sectionRites}
        newListZotero={newListZotero}
        today={today}
      />
      {runningContent}
    </PageWorkspace>
  );
}

async function essayPage(
  address: EssayAddress,
  user: User["id"],
  { quest, title }: { readonly quest: string; readonly title: string },
  {
    paragraph,
    after,
    inside,
    exporting,
  }: {
    readonly paragraph: string | readonly string[] | undefined;
    readonly after: string | readonly string[] | undefined;
    readonly inside: string | readonly string[] | undefined;
    readonly exporting: boolean;
  },
): Promise<JSX.Element> {
  if (exporting) {
    const essay = await readEssayExport(user, address);
    if (essay !== undefined) {
      return (
        <ExportPage key={address.essayId} address={address} essay={essay} />
      );
    }
  }
  const target = parseParagraphTarget(paragraph, after, inside);
  if (target !== undefined) {
    const view = await readParagraphEditor(user, address, target);
    if (view !== undefined) {
      const key = view.current?.id ?? newParagraphKey(address.essayId, target);
      return (
        <ParagraphEditor
          key={key}
          address={address}
          title={title}
          target={target}
          view={view}
        />
      );
    }
  }
  return (
    <EssayPage
      key={address.essayId}
      address={address}
      viewer={user}
      quest={quest}
      title={title}
      back={sectionPath(address.questId)}
      outline={await readEssayOutline(user, address.questId, address.essayId)}
    />
  );
}

async function ItemNotes({
  user,
  questId,
  itemId,
  type,
}: {
  readonly user: UserId;
  readonly questId: QuestId;
  readonly itemId: ListItemId;
  readonly type: ListType;
}): Promise<JSX.Element> {
  let notes: Awaited<ReturnType<typeof readListItemNotes>>;
  try {
    notes = await readListItemNotes(user, questId, itemId);
  } catch (error) {
    if (error instanceof AppError) {
      return <ItemNotesUnavailable />;
    }
    throw error;
  }
  return (
    <ListItemNotes
      questId={questId}
      itemId={itemId}
      notes={notes}
      heading={LIST_ITEM_NOTES_COPY.heading(type)}
    />
  );
}

async function QuestContent({
  params,
  searchParams,
}: PageProps<"/quests/[questId]">): Promise<JSX.Element> {
  const [
    { questId },
    {
      panel,
      section,
      item,
      zotero: zoteroOutcome,
      paragraph,
      after,
      inside,
      export: exporting,
    },
    viewer,
  ] = await Promise.all([params, searchParams, requireUser()]);
  const user = viewer.id;
  const quest = await getQuest(user, questId);
  if (quest === undefined) {
    return <QuestNotFound />;
  }
  const listId = LIST_ID.safeParse(section).data;
  const itemId = LIST_ITEM_ID.safeParse(item).data;
  let selected: Awaited<ReturnType<typeof readListItem>>;
  if (item !== undefined) {
    if (itemId === undefined || listId === undefined) {
      return <QuestNotFound />;
    }
    selected = await readListItem(user, quest.id, itemId);
    if (selected === undefined) {
      return <QuestNotFound />;
    }
    if (selected.list.id !== listId) {
      redirect(
        listPath({ questId: quest.id, listId: selected.list.id, itemId }),
      );
    }
  }
  const [people, lists, performances, activity] = await Promise.all([
    listQuestPeople(user, quest.id),
    readLists(user, quest.id),
    listPerformances(user, quest.id),
    readActivityNow(user),
  ]);
  const owner = quest.sharing.kind !== "joined";
  const list = selected?.list ?? lists.find(({ id }) => id === listId);
  // A viewer who hasn't turned on Rites sees no performance.
  let runningPerformance: Performance | undefined;
  if (viewer.ritesEnabled) {
    runningPerformance = performances.find(({ endedAt }) => endedAt === null);
  }
  const current = SECTION.safeParse(section).data;
  const onOverview =
    (current === undefined || current === "zotero") && list === undefined;
  const needsListTools =
    onOverview ||
    selected !== undefined ||
    (list !== undefined && ITEM_LIST_TYPE.safeParse(list.type).success);
  let zoteroListsRead: Promise<ZoteroList[]> | undefined;
  if (onOverview) {
    zoteroListsRead = readZoteroLists(
      user,
      quest.id,
      lists
        .filter(({ type }) => type === "zotero-collection")
        .map(({ id }) => id),
    );
  } else if (list?.type === "zotero-collection") {
    zoteroListsRead = readZoteroLists(user, quest.id, [list.id]);
  }
  let historyRead: Promise<TaskHistory | undefined> | undefined;
  let todayRead: Promise<LocalDate | undefined> | undefined;
  let moveQuestsRead: Promise<MoveQuest[]> | undefined;
  if (needsListTools) {
    historyRead = readTaskHistoryNow(user, quest.id);
    moveQuestsRead = readMoveQuests(user, quest.id);
  }
  if (needsListTools || runningPerformance !== undefined) {
    todayRead = readQuestToday(user, quest.id);
  }
  const [history, today, moveQuests = [], zoteroLists = []] = await Promise.all(
    [historyRead, todayRead, moveQuestsRead, zoteroListsRead],
  );
  let listPage: JSX.Element | undefined;
  let essayTools: Parameters<typeof QuestPanel>[0]["essay"];
  const zotero = zoteroLists.find(({ list: { id } }) => id === list?.id);
  if (selected !== undefined) {
    const { item: listItem, list: currentList } = selected;
    let tallies: Awaited<ReturnType<typeof readQuestTallies>> | undefined;
    let dateItems: Awaited<ReturnType<typeof readListItemsNow>> | undefined;
    if (currentList.type === "tally") {
      tallies = await readQuestTallies(user, quest.id);
    } else if (currentList.type === "date") {
      dateItems = await readListItemsNow(user, quest.id, currentList.id);
    }
    listPage = (
      <ListItemPage
        key={listItem.id}
        questId={quest.id}
        list={currentList}
        item={listItem}
        moveQuests={moveQuests}
        today={today}
        tallies={tallies}
        dateItems={dateItems}
        history={history}
      >
        <ItemNotes
          key={listItem.id}
          user={user}
          questId={quest.id}
          itemId={listItem.id}
          type={currentList.type}
        />
      </ListItemPage>
    );
  } else if (zotero !== undefined) {
    listPage = (
      <ZoteroListPage
        key={zotero.list.id}
        questId={quest.id}
        quest={quest.name}
        back={sectionPath(quest.id)}
        zotero={zotero}
        owner={owner}
      />
    );
  } else if (list?.type === "essay") {
    const address = { questId: quest.id, essayId: list.id };
    const [page, view] = await Promise.all([
      essayPage(
        address,
        user,
        { quest: quest.name, title: list.name },
        {
          paragraph,
          after,
          inside,
          exporting: exporting === "1",
        },
      ),
      readEssayTools(user, address),
    ]);
    listPage = page;
    if (view !== undefined) {
      essayTools = { address, view };
    }
  } else if (
    list !== undefined &&
    ITEM_LIST_TYPE.safeParse(list.type).success
  ) {
    let talliesRead: ReturnType<typeof readQuestTallies> | undefined;
    if (list.type === "tally") {
      talliesRead = readQuestTallies(user, quest.id);
    }
    const [contents, rites, tallies] = await Promise.all([
      readListItemsNow(user, quest.id, list.id),
      performableRites(viewer, runningPerformance !== undefined),
      talliesRead,
    ]);
    listPage = (
      <ListPage
        key={list.id}
        questId={quest.id}
        list={list}
        contents={contents}
        moveQuests={moveQuests}
        history={history}
        tallies={tallies}
        rites={rites}
        today={today}
      />
    );
  }
  const stage = {
    questId: quest.id,
    viewer: user,
    author: viewer.name ?? PERFORMANCE_COPY.unnamed,
    today,
  };
  let running: ReactNode;
  if (runningPerformance !== undefined) {
    const entries = await readPerformanceMessages(user, runningPerformance.id);
    running = (
      <RunningPerformance
        key={runningPerformance.id}
        performance={runningPerformance}
        stage={stage}
        answered={entries.map(({ id }) => id)}
        given={entries.flatMap(({ replyIndex }) => replyIndex ?? [])}
      >
        <PerformanceTranscript
          performance={runningPerformance}
          entries={entries}
        />
      </RunningPerformance>
    );
  }
  // Zotero setup is the owner's alone, in the New list dialog on the
  // overview, which opens on it there; members see the overview.
  let newListZotero: NewListZotero | undefined;
  if (owner) {
    let setup: JSX.Element | undefined;
    if (current === "zotero") {
      setup = (
        <ZoteroSetupPanel
          questId={quest.id}
          setup={await readZoteroSetup(user)}
          outcome={ZOTERO_OUTCOME.safeParse(zoteroOutcome).data}
          shared={quest.sharing.kind === "shared"}
        />
      );
    }
    newListZotero = {
      href: sectionPath(quest.id, "zotero"),
      back: sectionPath(quest.id),
      setup,
    };
  }
  let overview: JSX.Element | undefined;
  if (onOverview) {
    overview = await overviewOf({
      user,
      quest,
      lists,
      history,
      runningContent: running,
      moveQuests,
      rites: performableRites(viewer, runningPerformance !== undefined),
      zoteroLists,
      newListZotero,
      today,
    });
  }
  const show = PANEL_FIGHT.safeParse(panel).data;
  return (
    <QuestSidePanel
      initiallyOpen={show !== undefined}
      labels={QUEST_OVERVIEW_COPY.panel}
      panel={
        <QuestPanel
          account={user}
          activity={activity}
          quest={quest}
          people={1 + (people?.members.length ?? 0)}
          essay={essayTools}
          onList={list !== undefined}
          show={show}
        />
      }
    >
      <PerformanceStarts key={quest.id} questId={quest.id}>
        <div
          data-quest-workspace=""
          className="flex min-w-0 flex-1 flex-col gap-5"
        >
          {overview}
          {quest.status !== "active" && !onOverview && (
            <Notice>{QUEST_STATUS_COPY.effects}</Notice>
          )}
          {listPage}
          {current === "members" && people !== undefined && (
            <QuestMembers
              viewer={user}
              people={people}
              quest={quest}
              back={sectionPath(quest.id)}
            />
          )}
          {!onOverview && running}
        </div>
      </PerformanceStarts>
    </QuestSidePanel>
  );
}

export { QuestContent };
