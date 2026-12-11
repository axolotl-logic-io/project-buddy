"use client";

import {
  type ChangeEvent,
  type JSX,
  type ReactNode,
  type SubmitEvent,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { z } from "zod";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { DateDialog } from "@/components/date-dialog.tsx";
import type { DateDraft } from "@/components/dated.ts";
import {
  keepLocalDraft,
  parseLocalDraft,
  readLocalDraftSnapshot,
  subscribeToLocalDraft,
} from "@/components/local-draft.ts";
import { TranscriptEntry } from "@/components/performance-transcript.tsx";
import { Button } from "@/components/ui/button.tsx";
import { TextAreaField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { useSettling } from "@/components/use-hydrated.ts";
import { usePerformanceScroll } from "@/components/use-performance-scroll.ts";
import { updatingMessage } from "@/errors/action-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { LIST_ITEM_DAY } from "@/lists/list-item.ts";
import {
  sendMessageAction,
  stopPerformanceAction,
} from "@/performances/performance-actions.ts";
import type { Performance } from "@/performances/performance-store.ts";
import { answerMessage } from "@/performances/performance-turn.ts";
import { REPLY_CHOICE } from "@/rites/rite.ts";
import { SIGN_IN_PATH } from "@/routes.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";

// A message being sent, with the reply the rite gave it in this browser.
const REQUEST = z.object({
  id: z.guid(),
  text: z.string(),
  reply: REPLY_CHOICE.optional(),
  answer: z.string(),
  // The day of the date the message adds to a Dates list.
  day: LIST_ITEM_DAY.optional(),
});
const DRAFT = z.object({ text: z.string(), request: REQUEST.optional() });
type Draft = z.infer<typeof DRAFT>;
type Request = z.infer<typeof REQUEST>;
const EMPTY: Draft = { text: "" };
function withoutDraft(): null {
  return null;
}

// The active performance's composer, under its transcript. The rite answers
// each message here in the browser, so its reply shows at once, while the
// server saves the message, its list item and the reply. On a Dates list,
// Send opens the Add a date dialog with the message as its text: Add date
// sends it with its day, and Cancel sends nothing and keeps the draft.
function MessageComposer({
  questId,
  performance,
  viewer,
  author,
  today,
  answered,
  given,
  children,
}: {
  readonly questId: QuestId;
  readonly performance: Performance;
  readonly viewer: UserId;
  readonly author: string;
  // The quest's today, which a message's date starts on.
  readonly today: LocalDate | undefined;
  // The ids of the messages saved in the performance.
  readonly answered: readonly string[];
  // The replies the rite has given in the performance, by place, in order.
  readonly given: readonly number[];
  readonly children: ReactNode;
}): JSX.Element {
  const performanceId = performance.id;
  const key = `performance:${viewer}:${performanceId}`;
  const root = usePerformanceScroll();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  // The message the server saved last, shown as sent until the transcript
  // holds it.
  const [sentId, setSentId] = useState<string>();
  const [draft, setDraft] = useState<Draft | null>(null);
  // The message the Add a date dialog is open on.
  const [dating, setDating] = useState<DateDraft | undefined>();
  const subscribe = useCallback(
    (changed: () => void): (() => void) => subscribeToLocalDraft(key, changed),
    [key],
  );
  const snapshot = useCallback(
    (): string | null => readLocalDraftSnapshot(key),
    [key],
  );
  const stored = useSyncExternalStore(subscribe, snapshot, withoutDraft);
  // A draft this browser keeps shows once hydrated.
  const settling = useSettling();
  const saved = draft ?? parseLocalDraft(stored, DRAFT) ?? EMPTY;
  const latestRef = useRef(saved);
  useLayoutEffect(() => {
    latestRef.current = saved;
  }, [saved]);
  const answeredId = saved.request?.id;
  const inTranscript =
    answeredId !== undefined && answered.includes(answeredId);
  const request = answeredId !== undefined && !inTranscript && saved.request;

  const update = useCallback(
    (value: Draft): void => {
      latestRef.current = value;
      setDraft(value);
      keepLocalDraft(key, value);
    },
    [key],
  );

  // The transcript holds the message now, so the draft forgets it.
  useLayoutEffect(() => {
    if (inTranscript) {
      update({ text: latestRef.current.text });
    }
  }, [inTranscript, update]);

  const enter = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>): void => {
      update({ ...latestRef.current, text: event.target.value });
    },
    [update],
  );

  const send = useCallback(
    async (next: Request): Promise<void> => {
      setBusy(true);
      setError("");
      setSignedOut(false);
      update({ ...latestRef.current, request: next });
      root.current?.dispatchEvent(new Event("send-message"));
      try {
        const result = await sendMessageAction({
          questId,
          performanceId,
          id: next.id,
          text: next.text,
          reply: next.reply,
          day: next.day,
        });
        if (result === undefined) {
          setSentId(next.id);
        } else {
          setError(result);
          setSignedOut(result === PERFORMANCE_COPY.signedOut);
        }
      } catch (failure) {
        setError(updatingMessage(failure) ?? PERFORMANCE_COPY.failed);
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
    },
    [performanceId, questId, root, update],
  );

  const act = useCallback(
    async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      const form = new FormData(
        event.currentTarget,
        event.nativeEvent.submitter,
      );
      if (form.get("stop") === "yes") {
        setBusy(true);
        try {
          setError(
            (await stopPerformanceAction({ questId, performanceId })) ?? "",
          );
        } catch {
          setError(PERFORMANCE_COPY.failed);
        } finally {
          setBusy(false);
        }
        return;
      }
      const { text } = latestRef.current;
      if (text.trim() === "") {
        return;
      }
      if (performance.listType === "date" && today !== undefined) {
        setDating({ text: text.trim(), day: today });
        return;
      }
      update({ text: "" });
      const { reply, choice } = answerMessage(
        performance,
        given,
        { text, author },
        Math.random,
      );
      await send({
        text,
        id: crypto.randomUUID(),
        reply: choice,
        answer: reply,
      });
    },
    [author, given, performance, performanceId, questId, send, today, update],
  );

  // Add date sends the message with its day, and the dialog closes.
  const sendDate = useCallback(
    async ({ text, day }: DateDraft): Promise<boolean> => {
      setDating(undefined);
      update({ text: "" });
      const { reply, choice } = answerMessage(
        performance,
        given,
        { text, author },
        Math.random,
      );
      await send({
        text,
        id: crypto.randomUUID(),
        reply: choice,
        answer: reply,
        day,
      });
      return true;
    },
    [author, given, performance, send, update],
  );
  const closeDate = useCallback((open: boolean): void => {
    if (!open) {
      setDating(undefined);
    }
  }, []);
  // Focus returns to the message once the dialog closes.
  const focusMessage = useCallback((event: Event): void => {
    event.preventDefault();
    inputRef.current?.focus();
  }, []);

  // While the message saves, the words beside Send say so.
  let status = "";
  if (busy === true) {
    status = PERFORMANCE_COPY.working;
  }

  const retry = useCallback(async (): Promise<void> => {
    if (request !== false && request !== undefined) {
      await send(request);
    }
  }, [request, send]);

  const submitAction = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(act(event));
    },
    [act],
  );
  const retrySend = useCallback((): void => {
    reportAsyncEventFailure(retry());
  }, [retry]);
  return (
    <div
      className="performance-thread [:root:has(&)]:overflow-anchor-none grid min-w-0 gap-3 pb-(--performance-keyboard-inset)"
      data-settling={settling}
      ref={root}
    >
      {children}
      {request !== false && request !== undefined && (
        <div className="grid min-w-0 gap-2">
          <TranscriptEntry
            author={author}
            text={request.text}
            reply={request.answer}
          />
        </div>
      )}
      <form
        className="sticky bottom-(--performance-keyboard-inset) z-2 grid gap-2 bg-surface"
        onSubmit={submitAction}
      >
        <TextAreaField
          label={PERFORMANCE_COPY.message}
          name="text"
          ref={inputRef}
          rows={2}
          onChange={enter}
          value={saved.text}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            disabled={busy === true || saved.text.trim() === ""}
          >
            {PERFORMANCE_COPY.send}
          </Button>
          <Button
            type="submit"
            name="stop"
            value="yes"
            variant="quiet"
            disabled={busy}
          >
            {PERFORMANCE_COPY.stop}
          </Button>
          {request !== false &&
            request !== undefined &&
            busy === false &&
            request.id !== sentId && (
              <Button type="button" variant="quiet" onClick={retrySend}>
                {PERFORMANCE_COPY.retry}
              </Button>
            )}
          <FormStatus icon="more" layout="compact">
            {status}
          </FormStatus>
        </div>
        {error !== "" && (
          <Alert>
            {error}
            {signedOut === true && (
              <>
                {" "}
                <TextLink href={SIGN_IN_PATH}>
                  {PERFORMANCE_COPY.signIn}
                </TextLink>
              </>
            )}
          </Alert>
        )}
      </form>
      {today !== undefined && performance.listType === "date" && (
        <DateDialog
          open={dating !== undefined}
          onOpenChange={closeDate}
          purpose={{
            title: DATES_COPY.dialog.addTitle(performance.listName),
            submit: DATES_COPY.dialog.add,
            saving: DATES_COPY.dialog.adding,
          }}
          draft={dating ?? { text: "", day: today }}
          today={today}
          problem={undefined}
          onSave={sendDate}
          onClosed={focusMessage}
        />
      )}
    </div>
  );
}

export { MessageComposer };
