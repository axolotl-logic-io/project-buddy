import type { Route } from "next";
import type { JSX } from "react";
import { z } from "zod";
import type { User } from "@/accounts/users-store.ts";
import { requireUser } from "@/auth/current-user.ts";
import { EditableScroll } from "@/components/editable-scroll.tsx";
import { EssayPage } from "@/components/essay/essay-page.tsx";
import { ExportPage } from "@/components/essay/export-page.tsx";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import type { FolioList } from "@/components/folio-list.ts";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { QuestFolio } from "@/components/quest-folio.tsx";
import { QuestMembers } from "@/components/quest-members.tsx";
import { QuestPanel } from "@/components/quest-panel.tsx";
import { QuestSettings } from "@/components/quest-settings.tsx";
import { QuestSharingMark } from "@/components/quest-sharing-mark.tsx";
import { QuestSidePanel } from "@/components/quest-side-panel.tsx";
import { Notice } from "@/components/ui/form-message.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { ZoteroListPage } from "@/components/zotero/zotero-list-page.tsx";
import { ZoteroSetupPanel } from "@/components/zotero/zotero-setup.tsx";
import {
  type EssayAddress,
  readEssayExport,
  readEssayOutline,
  readEssaySummary,
  readParagraphEditor,
} from "@/essays/essay-store.ts";
import { readEssayTools } from "@/essays/essay-word-store.ts";
import {
  type ParagraphTarget,
  parseParagraphTarget,
} from "@/essays/paragraph.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { readQuestToday } from "@/lists/date-store.ts";
import { ITEM_LIST_TYPE, LIST_ID, type ListId } from "@/lists/list.ts";
import { readListItemsNow } from "@/lists/list-item-store.ts";
import { readMoveQuests } from "@/lists/list-move-choices.ts";
import { readListPins } from "@/lists/list-pin-store.ts";
import { type List, readLists, readQuestList } from "@/lists/list-store.ts";
import { listQuestPeople } from "@/quests/membership-store.ts";
import { getQuest, type Quest } from "@/quests/store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { readQuestTallies } from "@/tallies/tally-store.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { QUEST_STATUS_COPY } from "@/ui/copy/quest-status.ts";
import { readZoteroSetup } from "@/zotero/zotero-connection.ts";
import {
  readZoteroList,
  readZoteroReferences,
} from "@/zotero/zotero-list-store.ts";
import { QuestNotFound } from "./quest-not-found.tsx";

const SECTION = z.enum(["members", "zotero"]);
// What Zotero answered when it sent the owner back to setup or a list.
const ZOTERO_OUTCOME = z.enum(["connected", "failed"]);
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

function readWhen<T>(
  needed: boolean,
  read: () => Promise<T>,
): Promise<T> | undefined {
  if (needed) {
    return read();
  }
  return undefined;
}

async function folioList(
  user: UserId,
  questId: QuestId,
  list: List,
): Promise<FolioList> {
  const href = sectionPath(questId, list.id);
  if (list.type === "essay") {
    return {
      list,
      href,
      contents: [],
      essay: await readEssaySummary(user, questId, list.id),
    };
  }
  if (list.type === "zotero-collection") {
    const zotero = await readZoteroReferences(user, questId, list.id);
    return { list, href, contents: [], zotero };
  }
  return {
    list,
    href,
    contents: await readListItemsNow(user, questId, list.id),
  };
}

async function newListSetup(
  user: UserId,
  quest: Quest,
  section: Section | undefined,
  outcome: unknown,
): Promise<NewListZotero | undefined> {
  if (quest.sharing.kind === "joined") {
    return;
  }
  let setup: JSX.Element | undefined;
  if (section === "zotero") {
    setup = (
      <ZoteroSetupPanel
        questId={quest.id}
        setup={await readZoteroSetup(user)}
        outcome={ZOTERO_OUTCOME.safeParse(outcome).data}
        shared={quest.sharing.kind === "shared"}
      />
    );
  }
  return {
    href: sectionPath(quest.id, "zotero"),
    back: sectionPath(quest.id),
    setup,
  };
}

async function overviewOf(
  { user, quest, today }: QuestStage,
  section: Section | undefined,
  outcome: unknown,
): Promise<JSX.Element> {
  const questId = quest.id;
  const [folio, pins, moveQuests, day, newListZotero] = await Promise.all([
    readLists(user, questId).then(async (lists) => {
      const [folios, tallies] = await Promise.all([
        Promise.all(lists.map((list) => folioList(user, questId, list))),
        readWhen(
          lists.some(({ type }) => type === "tally"),
          () => readQuestTallies(user, questId),
        ),
      ]);
      return { folios, tallies };
    }),
    readListPins(user, questId),
    readMoveQuests(user, questId),
    today,
    newListSetup(user, quest, section, outcome),
  ]);
  return (
    <PageWorkspace inset="quest">
      <header className="min-w-0">
        <div className="-me-2 flex items-center gap-x-1">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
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
          <QuestSettings key={quest.id} questId={quest.id} name={quest.name} />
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
        lists={folio.folios.sort(
          (left, right) =>
            Number(left.list.type === "essay") -
            Number(right.list.type === "essay"),
        )}
        tallies={folio.tallies}
        newListZotero={newListZotero}
        today={day}
      />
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

interface QuestStage {
  readonly user: UserId;
  readonly quest: Quest;
  readonly today: Promise<LocalDate | undefined> | undefined;
}

async function readPanelEssay(
  user: UserId,
  questId: QuestId,
  list: List | undefined,
): Promise<Parameters<typeof QuestPanel>[0]["essay"]> {
  if (list?.type === "essay") {
    const address = { questId, essayId: list.id };
    const view = await readEssayTools(user, address);
    if (view !== undefined) {
      return { address, view };
    }
  }
  return undefined;
}

type EssaySection = Parameters<typeof essayPage>[3];

async function renderSection(
  { user, quest, today }: QuestStage,
  list: List | undefined,
  essay: EssaySection,
): Promise<JSX.Element | undefined> {
  if (list === undefined) {
    return;
  }
  const { id: questId, name } = quest;
  if (list.type === "essay") {
    return await essayPage(
      { questId, essayId: list.id },
      user,
      { quest: name, title: list.name },
      essay,
    );
  }
  if (list.type === "zotero-collection") {
    const zotero = await readZoteroList(user, questId, list.id);
    if (zotero !== undefined) {
      return (
        <ZoteroListPage
          key={list.id}
          questId={questId}
          quest={name}
          back={sectionPath(questId)}
          zotero={zotero}
          owner={quest.sharing.kind !== "joined"}
        />
      );
    }
    return;
  }
  const [contents, moveQuests, tallies, day] = await Promise.all([
    readListItemsNow(user, questId, list.id),
    readMoveQuests(user, questId),
    readWhen(list.type === "tally", () => readQuestTallies(user, questId)),
    today,
  ]);
  return (
    <EditableScroll
      key={list.id}
      view="page"
      questId={questId}
      list={list}
      contents={contents}
      moveQuests={moveQuests}
      today={day}
      tallies={tallies}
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
  if (quest === undefined) {
    return <QuestNotFound />;
  }
  const listId = LIST_ID.safeParse(section).data;
  const current = SECTION.safeParse(section).data;
  let list: List | undefined;
  if (listId !== undefined) {
    list = await readQuestList(user, quest.id, listId);
  }
  const onOverview = current !== "members" && list === undefined;
  const today = readWhen(
    onOverview || ITEM_LIST_TYPE.safeParse(list?.type).success,
    () => readQuestToday(user, quest.id),
  );
  const stage = { quest, user, today };
  let sectionContent: Promise<JSX.Element | undefined>;
  if (onOverview) {
    sectionContent = overviewOf(stage, current, zoteroOutcome);
  } else {
    sectionContent = renderSection(stage, list, {
      paragraph,
      after,
      inside,
      exporting: exporting === "1",
    });
  }
  const [people, content, essayTools] = await Promise.all([
    readWhen(current === "members" || quest.sharing.kind !== "private", () =>
      listQuestPeople(user, quest.id),
    ),
    sectionContent,
    readPanelEssay(user, quest.id, list),
  ]);

  return (
    <QuestSidePanel
      initiallyOpen={false}
      labels={QUEST_OVERVIEW_COPY.panel}
      panel={
        <QuestPanel
          account={user}
          quest={quest}
          people={1 + (people?.members.length ?? 0)}
          onList={list !== undefined}
          essay={essayTools}
        />
      }
    >
      <div
        data-quest-workspace=""
        className="flex min-w-0 flex-1 flex-col gap-5"
      >
        {quest.status !== "active" && !onOverview && (
          <Notice>{QUEST_STATUS_COPY.effects}</Notice>
        )}
        {content}
        {current === "members" && people !== undefined && (
          <QuestMembers
            viewer={user}
            people={people}
            quest={quest}
            back={sectionPath(quest.id)}
          />
        )}
      </div>
    </QuestSidePanel>
  );
}

export { QuestContent };
