"use client";

import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  type JSX,
  type ReactNode,
  type SubmitEvent,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { FormDialog } from "@/components/form-dialog.tsx";
import { NewListBackContext } from "@/components/new-list-back-context.ts";
import { NewListFoot } from "@/components/new-list-foot.tsx";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { Button } from "@/components/ui/button.tsx";
import { focusDialogStepStart } from "@/components/ui/dialog-step-focus.ts";
import {
  DialogChoice,
  DialogStepMarks,
} from "@/components/ui/dialog-steps.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { updatingMessage } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId, ListType } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const COPY: typeof QUEST_OVERVIEW_COPY.newList = QUEST_OVERVIEW_COPY.newList;

// The kinds New list offers, in this order; Zotero Collection only to the
// quest's owner.
const TYPES: readonly ListType[] = [
  "task",
  "plain",
  "quick-note",
  "tally",
  "date",
  "zotero-collection",
  "essay",
];

// The dialog's two steps: the kind of list, then what that kind needs.
type Step = "kind" | "details";

// The dialog's forms are in the add box's form in React's tree, so their
// submits stop here instead of reaching it.
function stopSubmit(event: SyntheticEvent): void {
  event.stopPropagation();
}

// The first step: the kinds of list as tiles, then Cancel and Next.
function KindStep({
  types,
  type,
  onChoose,
  onNext,
}: {
  readonly types: readonly ListType[];
  readonly type: ListType;
  readonly onChoose: (type: ListType) => void;
  readonly onNext: () => void;
}): JSX.Element {
  const groupId = useId();
  const next = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      onNext();
    },
    [onNext],
  );
  return (
    <form className="dialog-step-form" onSubmit={next}>
      <fieldset className="dialog-choices new-list-kinds">
        <legend className="sr-only">{COPY.kindLegend}</legend>
        {types.map((option) => {
          let className = "";
          if (option === "zotero-collection") {
            className = "new-list-zotero-choice";
          }
          return (
            <DialogChoice
              key={option}
              className={className}
              group={groupId}
              value={option}
              checked={option === type}
              icon={`list-${option}`}
              name={LISTS_COPY.types[option]}
              hint={COPY.tiles(option)}
              onChoose={onChoose}
            />
          );
        })}
      </fieldset>
      <NewListFoot>
        <Dialog.Close asChild={true}>
          <Button variant="quiet">{COPY.cancel}</Button>
        </Dialog.Close>
        <Button type="submit">
          {COPY.next}
          <Icon name="chevron-right" />
        </Button>
      </NewListFoot>
    </form>
  );
}

// The name of a list of one of the item kinds, then Back and Create list.
function NamedListForm({
  questId,
  type,
  known,
  onMade,
}: {
  readonly questId: QuestId;
  readonly type: ListType;
  readonly known: readonly ListId[];
  readonly onMade: (
    known: readonly ListId[],
    name: string,
    essay?: ListId,
  ) => void;
}): JSX.Element {
  const router = useRouter();
  const [making, setMaking] = useState<boolean>(false);
  const [refused, setRefused] = useState<string | undefined>();
  const make = useCallback(
    async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      form.set("questId", questId);
      form.set("type", type);
      const name = String(form.get("name") ?? "").trim();
      setRefused(undefined);
      setMaking(true);
      let result: Awaited<ReturnType<typeof saveListAction>> = {
        error: COPY.failed,
      };
      try {
        result = await saveListAction({}, form);
      } catch (error) {
        const message = updatingMessage(error);
        if (message !== undefined) {
          result = { error: message };
        }
      }
      setMaking(false);
      if (result.saved !== true) {
        setRefused(result.error);
        return;
      }
      // known is the lists from before the action, in this render.
      if (type === "essay" && result.listId !== undefined) {
        onMade(known, name, result.listId);
        router.push(`/quests/${questId}?section=${result.listId}`);
        return;
      }
      onMade(known, name);
    },
    [known, onMade, questId, router, type],
  );
  let label = LISTS_COPY.fields.name;
  if (type === "essay") {
    label = ESSAY_COPY.title;
  }
  let status = "";
  if (making) {
    status = COPY.creating;
  }
  const submitNewList = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(make(event));
    },
    [make],
  );
  return (
    <form className="dialog-step-form" onSubmit={submitNewList}>
      <TextField
        autoComplete="off"
        label={label}
        hint={COPY.hints(type)}
        name="name"
        required={true}
      />
      {refused !== undefined && (
        <Alert>
          <span>{refused}</span>
        </Alert>
      )}
      <FormStatus>{status}</FormStatus>
      <NewListFoot>
        <Button aria-busy={making} disabled={making} type="submit">
          {COPY.create}
        </Button>
      </NewListFoot>
    </form>
  );
}

// New list, in the add box or under the All lists table, and its dialog,
// in two steps: the new list's kind, then its name, or Zotero setup for a
// Zotero Collection. Opening and closing it makes nothing; only its forms
// do. The add box's opens by itself on Zotero setup when the page shows
// it, as when Zotero sends the owner back.
function NewListDialog({
  questId,
  known,
  zotero,
  onMade,
  place = "add-box",
}: {
  readonly questId: QuestId;
  // The quest's lists now.
  readonly known: readonly ListId[];
  // Zotero setup, for the quest's owner alone.
  readonly zotero: NewListZotero | undefined;
  // Called when a list is made, with the lists there were before it.
  readonly onMade: (
    known: readonly ListId[],
    name: string,
    essay?: ListId,
  ) => void;
  // Where its button is: in the add box, or under the All lists table.
  // Only the add box's dialog opens by itself on Zotero setup's address.
  readonly place?: "add-box" | "all-lists";
}): JSX.Element {
  const router = useRouter();
  const setupShown = zotero?.setup !== undefined && place === "add-box";
  const [open, setOpen] = useState(setupShown);
  const [type, setType] = useState<ListType>(() => {
    if (setupShown) {
      return "zotero-collection";
    }
    return "task";
  });
  const [step, setStep] = useState<Step>(() => {
    if (setupShown) {
      return "details";
    }
    return "kind";
  });
  const [loading, startLoading] = useTransition();
  const stepRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef<boolean>(false);
  // A new step's first control takes focus, as the button that moved
  // there is gone.
  useEffect(() => {
    if (!movedRef.current) {
      return;
    }
    movedRef.current = false;
    focusDialogStepStart(stepRef.current, ".zotero-collection input");
  });
  const changeOpen = useCallback(
    (next: boolean): void => {
      setOpen(next);
      if (next) {
        return;
      }
      setType("task");
      setStep("kind");
      if (zotero !== undefined && zotero.setup !== undefined) {
        router.replace(zotero.back, { scroll: false });
      }
    },
    [router, zotero],
  );
  const toDetails = useCallback((): void => {
    movedRef.current = true;
    setStep("details");
    if (
      type === "zotero-collection" &&
      zotero !== undefined &&
      zotero.setup === undefined
    ) {
      startLoading(() => {
        router.replace(zotero.href, { scroll: false });
      });
    }
  }, [router, type, zotero]);
  const toKind = useCallback((): void => {
    movedRef.current = true;
    setStep("kind");
  }, []);
  const made = useCallback(
    (before: readonly ListId[], name: string, essay?: ListId): void => {
      setOpen(false);
      setType("task");
      setStep("kind");
      if (essay === undefined) {
        onMade(before, name);
      }
    },
    [onMade],
  );
  const types = TYPES.filter(
    (option) => option !== "zotero-collection" || zotero !== undefined,
  );
  let body: ReactNode;
  if (step === "kind") {
    body = (
      <KindStep
        types={types}
        type={type}
        onChoose={setType}
        onNext={toDetails}
      />
    );
  } else if (type !== "zotero-collection") {
    body = (
      <NamedListForm
        key={type}
        questId={questId}
        type={type}
        known={known}
        onMade={made}
      />
    );
  } else if (zotero?.setup !== undefined && !loading) {
    body = zotero.setup;
  } else {
    body = (
      <>
        <p className="zotero-hint" role="status">
          {COPY.loadingZotero}
        </p>
        <NewListFoot />
      </>
    );
  }
  let title: string = COPY.title;
  if (step === "details") {
    title = COPY.titleOf(type);
  }
  let current = 0;
  let back: (() => void) | undefined;
  if (step === "details") {
    current = 1;
    back = toKind;
  }
  return (
    <FormDialog
      title={title}
      closeLabel={COPY.close}
      open={open}
      onOpenChange={changeOpen}
      trigger={
        <Button variant="quiet" className={`${place}-new`}>
          <Icon name="plus" />
          {QUEST_OVERVIEW_COPY.addBox.newList}
        </Button>
      }
    >
      <div className="dialog-step-form" onSubmit={stopSubmit} ref={stepRef}>
        <DialogStepMarks
          label={COPY.steps}
          steps={[COPY.kind, COPY.details]}
          current={current}
        />
        <NewListBackContext value={back}>{body}</NewListBackContext>
      </div>
    </FormDialog>
  );
}

export { NewListDialog };
