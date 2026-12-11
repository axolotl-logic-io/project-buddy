"use client";

import type { Route } from "next";
import {
  type ChangeEvent,
  type JSX,
  useCallback,
  useId,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import { LocalTime } from "@/components/local-time.tsx";
import { ScrollEmpty, ScrollHeader } from "@/components/scroll-heading.tsx";
import { BackLink } from "@/components/ui/back-link.tsx";
import { Button } from "@/components/ui/button.tsx";
import { TextInput } from "@/components/ui/field-control.tsx";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import {
  NO_FILTERS,
  type ReferenceFilters,
  splitReferences,
  withReferenceChange,
} from "@/zotero/reference-view.ts";
import {
  connectZoteroAction,
  syncZoteroListAction,
} from "@/zotero/zotero-actions.ts";
import type { ZoteroList } from "@/zotero/zotero-list-store.ts";
import { ZoteroFilterMenu } from "./zotero-filters.tsx";
import { ZoteroListSettings } from "./zotero-list-settings.tsx";
import { ZoteroReferences } from "./zotero-references.tsx";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;

// The owner's button that sends them to Zotero to connect again, then back
// to this list, asking for permission to change the library when write is
// true.
function ReconnectForm({
  questId,
  section,
  write,
  label,
}: {
  readonly questId: QuestId;
  readonly section: string;
  readonly write: boolean;
  readonly label: string;
}): JSX.Element {
  const {
    state,
    nativeAction,
    submit,
    pending,
    problem: updateProblem,
  } = useFormAction(connectZoteroAction, {});
  return (
    <form action={nativeAction} onSubmit={submit} className="zotero-reconnect">
      <input name="questId" type="hidden" value={questId} />
      <input name="section" type="hidden" value={section} />
      {write === true && <input name="write" type="hidden" value="on" />}
      <Button type="submit" disabled={pending}>
        {label}
      </Button>
      <FormStatus icon="alert">{updateProblem ?? state.error}</FormStatus>
    </form>
  );
}

// What the last sync sent or left waiting, and each work it skipped because
// the work left the collection.
function SyncSummary({ zotero }: { readonly zotero: ZoteroList }): JSX.Element {
  const { lastSync } = zotero;
  let summary = COPY.synced(lastSync);
  let icon: "check" | "alert" = "check";
  if (lastSync.kind === "failed") {
    icon = "alert";
    summary = `${COPY.failed(lastSync)} ${ZOTERO_COPY.problems[lastSync.problem]}`;
  }
  return (
    <div className="zotero-sync-summary">
      <FormStatus icon={icon}>{summary}</FormStatus>
      {lastSync.skipped.length > 0 && (
        <div>
          <p>{COPY.skipped}</p>
          <ul className="list-disc ps-6">
            {lastSync.skipped.map(({ key, text }) => (
              <li key={key}>{text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// How many checkmark changes and notes wait for the next sync.
function waitingOf(zotero: ZoteroList): {
  readonly marks: number;
  readonly notes: number;
} {
  let marks = 0;
  let notes = 0;
  for (const reference of zotero.references) {
    marks += Number(reference.pending !== undefined);
    notes += reference.notes.filter(({ waiting }) => waiting).length;
  }
  return { marks, notes };
}

// The last successful sync time. The owner also sees the Sync button and
// how many changes are waiting.
function SyncBar({
  questId,
  zotero,
  owner,
}: {
  readonly questId: QuestId;
  readonly zotero: ZoteroList;
  readonly owner: boolean;
}): JSX.Element {
  const [syncing, startSync] = useTransition();
  const [problem, setProblem] = useState<string | undefined>();
  const { list } = zotero;
  const sync = useCallback((): void => {
    setProblem(undefined);
    startSync(async () => {
      const result = await withUpdateFeedback(
        () => syncZoteroListAction(questId, list.id),
        (message) => ({ ok: false, message }),
      );
      if (!result.ok) {
        setProblem(result.message);
      }
    });
  }, [list.id, questId]);
  let label: string = COPY.sync;
  if (syncing) {
    label = COPY.syncing;
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      {owner === true && (
        <Button onClick={sync} disabled={syncing} aria-busy={syncing}>
          {label}
        </Button>
      )}
      {owner === true && zotero.pending > 0 && (
        <span className="text-muted text-sm italic">
          {COPY.pending(waitingOf(zotero))}
        </span>
      )}
      <FieldHint className="ms-auto">
        {COPY.lastSynced}{" "}
        <LocalTime dateTime={zotero.syncedAt} detail="minute" />
      </FieldHint>
      {problem !== undefined && (
        <div className="basis-full">
          <Alert>{problem}</Alert>
        </div>
      )}
    </div>
  );
}

// Why marks are closed or checkmarks are missing, and for the owner, the
// way to reconnect.
function ListNotices({
  questId,
  zotero,
  owner,
}: {
  readonly questId: QuestId;
  readonly zotero: ZoteroList;
  readonly owner: boolean;
}): JSX.Element {
  const { unavailable, lastSync, list } = zotero;
  const reconnect =
    owner &&
    (unavailable === "access-ended" ||
      unavailable === "other-account" ||
      (lastSync.kind === "failed" && lastSync.problem === "no-write-access"));
  return (
    <>
      {unavailable !== undefined && (
        <Notice>
          {ZOTERO_COPY.unavailable[unavailable]}{" "}
          {zotero.checkmarkTag !== undefined && COPY.marksClosed}
        </Notice>
      )}
      {zotero.checkmarkTag !== undefined && !zotero.checkmarksShown && (
        <Notice>{COPY.newTag}</Notice>
      )}
      {reconnect === true && (
        <ReconnectForm
          questId={questId}
          section={list.id}
          write={
            zotero.checkmarkTag !== undefined ||
            (lastSync.kind === "failed" &&
              lastSync.problem === "no-write-access")
          }
          label={ZOTERO_COPY.setup.connect}
        />
      )}
    </>
  );
}

// A Zotero Collection list on its own page: a link back to the quest, the
// list's name and size, and for the quest's owner its settings and Sync;
// then the last sync, a search field with the Filter menu, and the
// references in the list's order.
function ZoteroListPage({
  questId,
  quest,
  back,
  zotero,
  owner,
}: {
  readonly questId: QuestId;
  // The quest's name, for the link back to it.
  readonly quest: string;
  readonly back: Route;
  readonly zotero: ZoteroList;
  // Whether the viewer owns the quest.
  readonly owner: boolean;
}): JSX.Element {
  const settingsId = useId();
  const searchId = useId();
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<ReferenceFilters>(NO_FILTERS);
  const clearFilters = useCallback((): void => {
    setFilters(NO_FILTERS);
  }, []);
  const toggleSettings = useCallback((): void => {
    setSettingsOpen((shown) => !shown);
  }, []);
  const changeSearch = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setSearch(event.target.value);
    },
    [],
  );
  const { list } = zotero;
  const [references, showChange] = useOptimistic(
    zotero.references,
    withReferenceChange,
  );
  const { open } = splitReferences(references);
  let checkmarks: "markable" | "shown" | "hidden" = "hidden";
  if (zotero.markable) {
    checkmarks = "markable";
  } else if (zotero.checkmarksShown) {
    checkmarks = "shown";
  }
  // The filters that read checkmarks wait while the list shows none.
  const checkable = checkmarks !== "hidden";
  const inEffect: ReferenceFilters = {
    ...filters,
    hideChecked: filters.hideChecked && checkable,
    uncheckedOrNotes: filters.uncheckedOrNotes && checkable,
  };
  return (
    <PageWorkspace
      inset="quest"
      flow="flex flex-col gap-4"
      className="list-page"
    >
      <ScrollHeader
        title={list.name}
        count={COPY.count(open.length)}
        back={
          <BackLink href={back} aria-label={ZOTERO_COPY.setup.back(quest)}>
            {quest}
          </BackLink>
        }
        actions={
          owner === true && (
            <Button
              variant="quiet"
              className="shrink-0 px-0 aria-expanded:bg-field aria-expanded:text-primary"
              aria-label={LISTS_COPY.settings}
              title={LISTS_COPY.settings}
              aria-expanded={settingsOpen}
              aria-controls={settingsId}
              onClick={toggleSettings}
            >
              <Icon name="settings" />
            </Button>
          )
        }
      >
        {owner === true && (
          <div
            id={settingsId}
            className="mt-4 rounded-box border border-line/70 bg-field/45 p-4"
            hidden={!settingsOpen}
          >
            <ZoteroListSettings questId={questId} zotero={zotero} />
          </div>
        )}
      </ScrollHeader>
      <SyncBar questId={questId} zotero={zotero} owner={owner} />
      <SyncSummary zotero={zotero} />
      <ListNotices questId={questId} zotero={zotero} owner={owner} />
      <div className="@container flex items-center gap-2 [&>.input-field]:min-h-(--target-size) [&>.input-field]:min-w-0 [&>.input-field]:flex-1">
        <label htmlFor={searchId} className="sr-only">
          {COPY.search}
        </label>
        <TextInput
          id={searchId}
          type="search"
          placeholder={COPY.search}
          value={search}
          onChange={changeSearch}
        />
        <ZoteroFilterMenu
          filters={inEffect}
          checkable={checkable}
          onChange={setFilters}
        />
      </div>
      {zotero.references.length === 0 && (
        <ScrollEmpty>{COPY.empty}</ScrollEmpty>
      )}
      <ZoteroReferences
        questId={questId}
        listId={list.id}
        label={list.name}
        references={references}
        showChange={showChange}
        checkmarks={checkmarks}
        notesOpen={zotero.unavailable === undefined}
        search={search}
        filters={inEffect}
        onClearFilters={clearFilters}
      />
    </PageWorkspace>
  );
}

export { ReconnectForm, ZoteroListPage };
