import type { Route } from "next";
import type { JSX, ReactNode } from "react";
import { z } from "zod";
import type { User } from "@/accounts/users-store.ts";
import { requireUser } from "@/auth/current-user.ts";
import { EssayPage } from "@/components/essay/essay-page.tsx";
import { ExportPage } from "@/components/essay/export-page.tsx";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import { ListPage } from "@/components/list-page.tsx";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { PerformanceTranscript } from "@/components/performance-transcript.tsx";
import { QuestFolio } from "@/components/quest-folio.tsx";
import { QuestMembers } from "@/components/quest-members.tsx";
import { QuestPanel } from "@/components/quest-panel.tsx";
import { QuestSharingMark } from "@/components/quest-sharing-mark.tsx";
import { QuestSidePanel } from "@/components/quest-side-panel.tsx";
import {
  PerformanceSlot,
  PerformanceStarts,
  RunningPerformance,
} from "@/components/running-performance.tsx";
import { Notice } from "@/components/ui/form-message.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { ZoteroListPage } from "@/components/zotero/zotero-list-page.tsx";
import { ZoteroSetupPanel } from "@/components/zotero/zotero-setup.tsx";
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
import type { QuestId } from "@/ids.ts";
import { readQuestToday } from "@/lists/date-store.ts";
import { ITEM_LIST_TYPE, LIST_ID, type ListId } from "@/lists/list.ts";
import { readListItemsNow, readNextTasks } from "@/lists/list-item-store.ts";
import { type MoveQuest, readMoveQuests } from "@/lists/list-move-choices.ts";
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

// The quest's overview, in the page's frame: its title, status and
// summary, then the add box and each list's section. While a performance
// runs it comes after the sections, which have no rite button, so starting
// one adds it where nothing follows it to move.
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
  const [contents, nextTasks, sectionRites, tallies, essays] =
    await Promise.all([
      Promise.all(
        lists.map(async ({ id, type }) => {
          if (!ITEM_LIST_TYPE.safeParse(type).success) {
            return [];
          }
          return await readListItemsNow(user, quest.id, id);
        }),
      ),
      readNextTasks(user, quest.id, 1),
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
    ]);
  return (
    <div className="page-workspace quest-folio">
      <FrameCorners />
      <header className="quest-focus-head">
        <div className="quest-focus-line">
          <h2
            data-quest-overview-heading=""
            className="quest-focus-title"
            tabIndex={-1}
          >
            {quest.name}
          </h2>
          <p className="quest-overview-meta">
            <span className="quest-status-mark">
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
            <p className="quest-overview-summary">{quest.startingContext}</p>
          )}
      </header>
      {quest.status !== "active" && (
        <Notice>{QUEST_STATUS_COPY.effects}</Notice>
      )}
      <QuestFolio
        moveQuests={moveQuests}
        questId={quest.id}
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
        next={nextTasks[0]?.id}
        rites={sectionRites}
        newListZotero={newListZotero}
        today={today}
      />
      {runningContent}
    </div>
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

async function QuestContent({
  params,
  searchParams,
}: PageProps<"/quests/[questId]">): Promise<JSX.Element> {
  const [
    { questId },
    {
      panel,
      section,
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
  // Render a missing quest within the stream. Throwing notFound() inside
  // the site's loading boundary hands rendering to the browser, which
  // would log React error #419.
  if (quest === undefined) {
    return <QuestNotFound />;
  }
  const [people, history, lists, performances, today, activity, nextTasks] =
    await Promise.all([
      listQuestPeople(user, quest.id),
      readTaskHistoryNow(user, quest.id),
      readLists(user, quest.id),
      listPerformances(user, quest.id),
      readQuestToday(user, quest.id),
      readActivityNow(user),
      readNextTasks(user, quest.id, 1),
    ]);
  const zoteroLists = await readZoteroLists(
    user,
    quest.id,
    lists.flatMap(({ id, type }) => {
      if (type === "zotero-collection") {
        return [id];
      }
      return [];
    }),
  );
  const owner = quest.sharing.kind !== "joined";
  const listId = LIST_ID.safeParse(section).data;
  const list = lists.find(({ id }) => id === listId);
  const moveQuests = await readMoveQuests(user, quest.id);
  // A viewer who hasn't turned on Rites sees no performance.
  let runningPerformance: Performance | undefined;
  if (viewer.ritesEnabled) {
    runningPerformance = performances.find(({ endedAt }) => endedAt === null);
  }
  let listPage: JSX.Element | undefined;
  let essayTools: Parameters<typeof QuestPanel>[0]["essay"];
  const zotero = zoteroLists.find(({ list: { id } }) => id === list?.id);
  if (zotero !== undefined) {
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
        next={nextTasks[0]?.id}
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
  const runningContent = <PerformanceSlot>{running}</PerformanceSlot>;
  const current = SECTION.safeParse(section).data;

  // Zotero setup is the owner's alone, in the New list dialog on the
  // overview, which opens on it there; members see the overview.
  const onOverview =
    (current === undefined || current === "zotero") && list === undefined;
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
      runningContent,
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
          nextTask={nextTasks[0]}
          quest={quest}
          people={1 + (people?.members.length ?? 0)}
          essay={essayTools}
          onList={list !== undefined}
          show={show}
        />
      }
    >
      <PerformanceStarts stage={stage}>
        <div className="quest-workspace quest-overview">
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
          {!onOverview && runningContent}
        </div>
      </PerformanceStarts>
    </QuestSidePanel>
  );
}

export { QuestContent };
