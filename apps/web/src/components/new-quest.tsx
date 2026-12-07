"use client";

import { unstable_rethrow } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  type JSX,
  type SubmitEvent,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { startQuestAction } from "@/app/(stream)/(site)/(workspace)/quests/actions.ts";
import type { Breadcrumb } from "@/components/breadcrumb.ts";
import { FormDialog } from "@/components/form-dialog.tsx";
import {
  type PendingPage,
  useShowPage,
} from "@/components/pending-page-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { focusDialogStepStart } from "@/components/ui/dialog-step-focus.ts";
import {
  DialogChoice,
  DialogStepFoot,
  DialogStepMarks,
} from "@/components/ui/dialog-steps.tsx";
import { TextAreaField, TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { QuestFrame } from "@/components/ui/page-frame.tsx";
import { updatingMessage } from "@/errors/action-error.ts";
import { QUEST_ID } from "@/ids.ts";
import {
  checkQuestName,
  QUEST_NAME_MAX_LENGTH,
  type QuestName,
} from "@/quests/quest-name.ts";
import {
  DEFAULT_QUEST_TEMPLATE,
  QUEST_TEMPLATES,
  type QuestTemplateId,
} from "@/quests/quest-template.ts";
import { NEW_QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";

// What the user entered in the dialog.
interface Entered {
  readonly name: string;
  readonly motivation: string;
}

const NOTHING_ENTERED: Entered = { name: "", motivation: "" };
const STEPS: readonly string[] = [
  NEW_QUEST_COPY.template,
  NEW_QUEST_COPY.details,
];

function TemplateStep({
  templateId,
  onChoose,
  onNext,
}: {
  readonly templateId: QuestTemplateId;
  readonly onChoose: (id: QuestTemplateId) => void;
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
      <div
        className="dialog-choices quest-template-choices"
        role="radiogroup"
        aria-labelledby={`${groupId}-legend`}
      >
        <span className="sr-only" id={`${groupId}-legend`}>
          {NEW_QUEST_COPY.templateLegend}
        </span>
        {QUEST_TEMPLATES.map(({ id, name, summary, icon, lists }) => (
          <DialogChoice
            key={id}
            className="quest-template-choice"
            group={groupId}
            value={id}
            checked={id === templateId}
            name={name}
            hint={summary}
            icon={icon}
            contents={
              lists.map((list) => list.name).join(" · ") ||
              NEW_QUEST_COPY.noLists
            }
            onChoose={onChoose}
          />
        ))}
      </div>
      <DialogStepFoot>
        <Dialog.Close asChild={true}>
          <Button variant="quiet">{NEW_QUEST_COPY.cancel}</Button>
        </Dialog.Close>
        <Button type="submit">
          {NEW_QUEST_COPY.next}
          <Icon name="chevron-right" />
        </Button>
      </DialogStepFoot>
    </form>
  );
}

// Whether the action's error is Next's own answer, such as the redirect
// that opens the started quest, which the router has already followed.
function answeredByNext(error: unknown): boolean {
  try {
    unstable_rethrow(error);
  } catch {
    return true;
  }
  return false;
}

function enteredIn(form: HTMLFormElement): Entered {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? ""),
    motivation: String(data.get("motivation") ?? ""),
  };
}

function NewQuestForm({
  entered,
  problem,
  onBack,
  onStart,
}: {
  readonly entered: Entered;
  readonly problem: string | undefined;
  readonly onBack: (entered: Entered) => void;
  readonly onStart: (entered: Entered) => void;
}): JSX.Element {
  const formRef = useRef<HTMLFormElement>(null);
  const back = useCallback((): void => {
    if (formRef.current !== null) {
      onBack(enteredIn(formRef.current));
    }
  }, [onBack]);
  const start = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      onStart(enteredIn(event.currentTarget));
    },
    [onStart],
  );
  return (
    <form
      className="dialog-step-form"
      ref={formRef}
      noValidate={true}
      onSubmit={start}
    >
      <TextField
        autoComplete="off"
        defaultValue={entered.name}
        label={NEW_QUEST_COPY.nameLabel}
        maxLength={QUEST_NAME_MAX_LENGTH}
        name="name"
        required={true}
      />
      <TextAreaField
        defaultValue={entered.motivation}
        label={QUESTS_COPY.motivationLabel}
        hint={QUESTS_COPY.motivationHint}
        name="motivation"
        rows={3}
      />
      {problem !== undefined && (
        <Alert>
          <span>{problem}</span>
        </Alert>
      )}
      <DialogStepFoot backLabel={NEW_QUEST_COPY.back} onBack={back}>
        <Button type="submit">{NEW_QUEST_COPY.start}</Button>
      </DialogStepFoot>
    </form>
  );
}

// The page of a quest just started, until the server's arrives: its name
// at the end of the trail, under Quests, and its empty frame.
function startedQuestPage(name: QuestName): PendingPage {
  return {
    trail: (current: readonly Breadcrumb[]): readonly Breadcrumb[] => [
      ...current.slice(0, -1),
      { label: QUESTS_COPY.heading, href: "/quests" },
      { label: name },
    ],
    main: <QuestFrame>{null}</QuestFrame>,
    compactTitle: true,
  };
}

// New quest, at the end of Quests' trail band, and its dialog. Opening
// and closing it starts nothing; only its form does. Starting a quest with
// a name closes the dialog and opens the quest's page at once, under the
// id the browser made for it. If the server refuses it, Quests comes back
// with the dialog open as the user left it, saying why.
function NewQuest(): JSX.Element {
  const showPage = useShowPage();
  const [open, setOpen] = useState(false);
  // Each refusal opens a new dialog. A refusal can come back while the
  // closed dialog is still fading out, and reopening that one would keep
  // focus where the user left it instead of on the dialog's first control.
  const [refusals, setRefusals] = useState(0);
  const [templateId, setTemplateId] = useState<QuestTemplateId>(
    DEFAULT_QUEST_TEMPLATE.id,
  );
  const [detailsShown, setDetailsShown] = useState<boolean>(false);
  const [entered, setEntered] = useState<Entered>(NOTHING_ENTERED);
  const [problem, setProblem] = useState<string | undefined>();
  const stepRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef<boolean>(false);
  useEffect(() => {
    if (movedRef.current) {
      movedRef.current = false;
      focusDialogStepStart(stepRef.current);
    }
  });
  const focusOnOpen = useCallback(
    (event: Event): void => {
      if (!detailsShown) {
        event.preventDefault();
        focusDialogStepStart(stepRef.current);
      }
    },
    [detailsShown],
  );
  const changeOpen = useCallback((next: boolean): void => {
    if (!next) {
      setTemplateId(DEFAULT_QUEST_TEMPLATE.id);
      setDetailsShown(false);
      setEntered(NOTHING_ENTERED);
      setProblem(undefined);
    }
    setOpen(next);
  }, []);
  const toDetails = useCallback((): void => {
    movedRef.current = true;
    setDetailsShown(true);
  }, []);
  const back = useCallback((draft: Entered): void => {
    movedRef.current = true;
    setEntered(draft);
    setDetailsShown(false);
  }, []);
  const start = useCallback(
    (details: Entered): void => {
      const checked = checkQuestName(details.name);
      if (checked.kind !== "named") {
        setProblem(
          NEW_QUEST_COPY.nameProblem(checked.kind, QUEST_NAME_MAX_LENGTH),
        );
        return;
      }
      const id = QUEST_ID.parse(crypto.randomUUID());
      setOpen(false);
      setProblem(undefined);
      startTransition(async () => {
        showPage(startedQuestPage(checked.name));
        let refusal: string | undefined = NEW_QUEST_COPY.failed;
        try {
          refusal = await startQuestAction({ ...details, id, templateId });
        } catch (error) {
          if (answeredByNext(error)) {
            refusal = undefined;
          } else {
            refusal = updatingMessage(error) ?? refusal;
          }
        }
        if (refusal === undefined) {
          return;
        }
        const why = refusal;
        startTransition(() => {
          setEntered(details);
          setProblem(why);
          setRefusals((count) => count + 1);
          setOpen(true);
        });
      });
    },
    [showPage, templateId],
  );
  let title: string = NEW_QUEST_COPY.title;
  let current = 0;
  let step = (
    <TemplateStep
      templateId={templateId}
      onChoose={setTemplateId}
      onNext={toDetails}
    />
  );
  if (detailsShown) {
    const template =
      QUEST_TEMPLATES.find(({ id }) => id === templateId) ??
      DEFAULT_QUEST_TEMPLATE;
    title = NEW_QUEST_COPY.detailsTitle(template.name);
    current = 1;
    step = (
      <NewQuestForm
        entered={entered}
        problem={problem}
        onBack={back}
        onStart={start}
      />
    );
  }
  return (
    <div className="new-quest-trail-tools">
      <FormDialog
        key={refusals}
        title={title}
        closeLabel={NEW_QUEST_COPY.close}
        open={open}
        onOpenChange={changeOpen}
        onOpenAutoFocus={focusOnOpen}
        trigger={
          <Button>
            <Icon name="plus" />
            <span className="new-quest-label">{NEW_QUEST_COPY.open}</span>
          </Button>
        }
      >
        <div className="dialog-step-form" ref={stepRef}>
          <DialogStepMarks
            current={current}
            label={NEW_QUEST_COPY.steps}
            steps={STEPS}
          />
          {step}
        </div>
      </FormDialog>
    </div>
  );
}

export { NewQuest };
