"use client";

import {
  type JSX,
  type ReactNode,
  useCallback,
  useState,
  useTransition,
} from "react";
import { CheckableFields } from "@/components/scroll-settings.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ConfirmDialog } from "@/components/ui/confirm-dialog.tsx";
import { DialogStepFoot } from "@/components/ui/dialog-steps.tsx";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { romanNumeral } from "@/ui/roman-numeral.ts";
import {
  createZoteroListAction,
  disconnectZoteroAction,
} from "@/zotero/zotero-actions.ts";
import type {
  CollectionNode,
  ZoteroSetup,
} from "@/zotero/zotero-connection.ts";
import { ReconnectForm } from "./zotero-list-page.tsx";

const COPY: typeof ZOTERO_COPY.setup = ZOTERO_COPY.setup;
const STEPS: typeof ZOTERO_COPY.setup.steps = ZOTERO_COPY.setup.steps;

// Where a setup step stands: finished, the one to do now, or one to come.
type StepState = "done" | "now" | "later";

// One numbered step of setup, with a rubric numeral, or a check once it
// is done, on a rail down to the next.
function SetupStep({
  number,
  state,
  title,
  children,
}: {
  readonly number: number;
  readonly state: StepState;
  readonly title: ReactNode;
  readonly children?: ReactNode;
}): JSX.Element {
  let mark = romanNumeral(number);
  if (state === "done") {
    mark = "✓";
  }
  return (
    <li
      className="group/setup-step relative grid grid-cols-row-leading gap-x-2.5 pb-3 not-last:after:absolute not-last:after:start-2.75 not-last:after:top-5.5 not-last:after:bottom-1 not-last:after:w-px not-last:after:bg-line/30"
      data-state={state}
    >
      <span
        className="relative grid size-5.5 place-items-center rounded-full border border-line bg-field font-heading font-semibold text-xs group-data-[state=done]/setup-step:border-primary group-data-[state=now]/setup-step:border-(--rubric) group-data-[state=done]/setup-step:bg-primary group-data-[state=now]/setup-step:bg-(--rubric) group-data-[state=done]/setup-step:text-on-primary group-data-[state=now]/setup-step:text-field"
        aria-hidden="true"
      >
        {mark}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="m-0 pt-0.5 font-heading font-semibold text-base leading-tight">
          {title}
        </h3>
        {children}
      </div>
    </li>
  );
}

// The library's collections as radio buttons, each with how many works it
// holds and each subcollection under its parent.
function CollectionTree({
  nodes,
  chosen,
  nested = false,
}: {
  readonly nested?: boolean;
  readonly nodes: readonly CollectionNode[];
  readonly chosen: string | undefined;
}): JSX.Element {
  let inset = "";
  if (nested === true) {
    inset = "ps-5";
  }
  return (
    <ul className={`m-0 list-disc p-0 [&>li]:marker:text-transparent ${inset}`}>
      {nodes.map((node) => (
        <li key={node.key}>
          <label className="relative flex min-h-9 pointer-coarse:min-h-(--target-size) cursor-pointer items-center gap-2 rounded-control px-3 py-1 has-checked:bg-secondary-surface has-checked:font-semibold has-checked:before:absolute has-checked:before:start-1 has-checked:before:size-rule-mark has-checked:before:rotate-45 has-checked:before:bg-header-gold">
            <input
              className="m-0 grid size-3.5 shrink-0 appearance-none place-items-center rounded-full border border-line bg-field checked:before:size-2 checked:before:rounded-full checked:before:bg-primary forced-colors:appearance-auto forced-colors:checked:before:content-none"
              type="radio"
              name="collectionKey"
              value={node.key}
              defaultChecked={node.key === chosen}
              required={true}
            />
            <span className="wrap-anywhere min-w-0">{node.name}</span>
            {node.count !== undefined && (
              <span className="ms-auto shrink-0 text-muted text-xs">
                <span aria-hidden="true">{formatCount(node.count)}</span>
                <span className="sr-only">{STEPS.count(node.count)}</span>
              </span>
            )}
          </label>
          {node.children.length > 0 && (
            <CollectionTree
              nodes={node.children}
              chosen={chosen}
              nested={true}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

// The first step, done: the connected account, and change, which
// disconnects it so the owner can connect another.
function ConnectedStep({
  username,
}: {
  readonly username: string;
}): JSX.Element {
  const [busy, startBusy] = useTransition();
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const disconnect = useCallback((): void => {
    startBusy(async () => {
      const result = await withUpdateFeedback(
        disconnectZoteroAction,
        (message) => ({ ok: false, message }),
      );
      if (!result.ok) {
        setProblem(result.message);
      }
    });
  }, []);
  const title = (
    <>
      {STEPS.connected}{" "}
      <small className="ms-1 font-body font-normal text-muted text-sm">
        <span className="sr-only">{COPY.connected(username)}</span>
        <span aria-hidden="true">{STEPS.connectedAs(username)}</span>
        <ConfirmDialog
          trigger={
            <button
              type="button"
              className="ms-1.5 cursor-pointer border-0 bg-transparent p-0 text-muted underline underline-offset-2 before:inline-block before:whitespace-pre before:no-underline before:content-log-date hover:text-foreground"
              disabled={busy}
              aria-label={COPY.disconnect}
            >
              {STEPS.change}
            </button>
          }
          title={COPY.disconnectConfirm.title}
          description={COPY.disconnectConfirm.description}
          confirmLabel={COPY.disconnectConfirm.confirm}
          cancelLabel={COPY.disconnectConfirm.cancel}
          onConfirm={disconnect}
          variant="danger"
        />
      </small>
    </>
  );
  return (
    <SetupStep number={1} state="done" title={title}>
      {problem !== undefined && <Alert>{problem}</Alert>}
    </SetupStep>
  );
}

// The Checkmarks step's title: its name, and that it is optional.
function CheckmarksTitle(): JSX.Element {
  return (
    <>
      {STEPS.checkmarks}{" "}
      <small className="ms-1 font-body font-normal text-muted text-sm">
        {STEPS.optional}
      </small>
    </>
  );
}

// Once Zotero is connected: the three steps, the collection to import and
// whether it is checkable, with Back and Create and sync at the foot.
function CreateForm({
  questId,
  username,
  collections,
  writeAccess,
  shared,
}: {
  readonly questId: QuestId;
  readonly username: string;
  readonly collections: readonly CollectionNode[];
  readonly writeAccess: boolean;
  readonly shared: boolean;
}): JSX.Element {
  const {
    state,
    nativeAction,
    submit,
    pending,
    problem: updateProblem,
  } = useFormAction(createZoteroListAction, {});
  const {
    collectionKey: collectionDraft,
    tag: tagDraft,
    checkable: checkableDraft,
  } = state.draft ?? {};
  const [checkable, setCheckable] = useState<boolean>(checkableDraft === "on");
  const blocked = checkable && !writeAccess;
  let createLabel: string = COPY.create;
  if (pending) {
    createLabel = COPY.creating;
  }
  return (
    <>
      <form
        action={nativeAction}
        onSubmit={submit}
        className="flex flex-col gap-3"
        aria-label={COPY.title}
      >
        <input name="questId" type="hidden" value={questId} />
        <ol className="m-0 flex list-none flex-col p-0">
          <ConnectedStep username={username} />
          <SetupStep number={2} state="now" title={STEPS.collection}>
            <fieldset className="flex flex-col gap-1 border-0 p-0">
              <legend className="sr-only">{COPY.collection}</legend>
              <FieldHint>{COPY.collectionHint}</FieldHint>
              <div className="inset-shadow-collection-field max-h-52 overflow-y-auto rounded-control border border-line bg-field p-1">
                <CollectionTree nodes={collections} chosen={collectionDraft} />
              </div>
            </fieldset>
          </SetupStep>
          <SetupStep number={3} state="later" title={<CheckmarksTitle />}>
            <CheckableFields
              checkable={checkable}
              tag={tagDraft}
              onCheckable={setCheckable}
              offHint={STEPS.checkmarksOff}
            />
            {blocked === true && <Notice>{COPY.needsWrite}</Notice>}
          </SetupStep>
        </ol>
        {shared === true && <Notice>{COPY.shared}</Notice>}
        <FormStatus icon="alert">{updateProblem ?? state.error}</FormStatus>
        <DialogStepFoot>
          <Button
            type="submit"
            disabled={pending || blocked}
            aria-busy={pending}
          >
            {createLabel}
          </Button>
        </DialogStepFoot>
      </form>
      {blocked === true && (
        <ReconnectForm
          questId={questId}
          section="zotero"
          write={true}
          label={COPY.connectWithWrite}
        />
      )}
    </>
  );
}

// Before Zotero is connected, or without collections to choose: the
// steps, with what stops the owner going on, and Back at the foot.
function WaitingSteps({
  questId,
  setup,
}: {
  readonly questId: QuestId;
  readonly setup: ZoteroSetup;
}): JSX.Element {
  let connect: JSX.Element;
  let collection: ReactNode;
  if (setup.kind === "connected") {
    connect = <ConnectedStep username={setup.connection.username} />;
    collection = <Notice>{COPY.collectionsUnavailable}</Notice>;
    if (setup.collections?.length === 0) {
      collection = <Notice>{COPY.noCollections}</Notice>;
    }
  } else {
    connect = (
      <SetupStep number={1} state="now" title={STEPS.connect}>
        {setup.kind === "not-configured" && (
          <Notice>{ZOTERO_COPY.problems["not-configured"]}</Notice>
        )}
        {setup.kind === "not-connected" && (
          <>
            <FieldHint>{COPY.connectHint}</FieldHint>
            <ReconnectForm
              questId={questId}
              section="zotero"
              write={true}
              label={COPY.connect}
            />
          </>
        )}
      </SetupStep>
    );
  }
  let collectionState: StepState = "later";
  if (setup.kind === "connected") {
    collectionState = "now";
  }
  return (
    <>
      <ol className="m-0 flex list-none flex-col p-0">
        {connect}
        <SetupStep number={2} state={collectionState} title={STEPS.collection}>
          {collection}
        </SetupStep>
        <SetupStep number={3} state="later" title={<CheckmarksTitle />} />
      </ol>
      <DialogStepFoot />
    </>
  );
}

// Zotero setup in the New list dialog, for the quest's owner, as three
// numbered steps: connect Zotero, choose a collection, and choose whether
// its references get checkmarks.
function ZoteroSetupPanel({
  questId,
  setup,
  outcome,
  shared,
}: {
  readonly questId: QuestId;
  readonly setup: ZoteroSetup;
  // What Zotero answered when it sent the user back, if it just did.
  readonly outcome: "connected" | "failed" | undefined;
  // Whether others can see the quest.
  readonly shared: boolean;
}): JSX.Element {
  let steps = <WaitingSteps questId={questId} setup={setup} />;
  if (
    setup.kind === "connected" &&
    setup.collections !== undefined &&
    setup.collections.length > 0
  ) {
    steps = (
      <CreateForm
        questId={questId}
        username={setup.connection.username}
        collections={setup.collections}
        writeAccess={setup.connection.writeAccess}
        shared={shared}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {outcome === "connected" && setup.kind === "connected" && (
        // The Connected step shows it; a screen reader hears it once.
        <p role="status" className="sr-only">
          {COPY.connectedNow}
        </p>
      )}
      {outcome === "failed" && <Alert>{COPY.connectFailed}</Alert>}
      {steps}
    </div>
  );
}

export { ZoteroSetupPanel };
