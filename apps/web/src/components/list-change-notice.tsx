import { type JSX, type ReactNode, useCallback, useRef } from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import type { ListHistoryAction } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

function ListChangeNotice({
  feedback,
  fresh = "",
  focusStatus = false,
}: {
  readonly feedback:
    | {
        readonly status: string | undefined;
        readonly problem: string | undefined;
        readonly historyAction?: ListHistoryAction | undefined;
        readonly busy: boolean;
      }
    | undefined;
  readonly fresh?: string | undefined;
  // The finder focuses the live message without scrolling its results.
  readonly focusStatus?: boolean;
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const history = feedback?.historyAction;
  const reverse = useCallback((): void => {
    ref.current?.focus({ preventScroll: focusStatus });
    reportAsyncEventFailure(history?.run());
  }, [focusStatus, history]);
  const problem = feedback?.problem;
  const alert = problem !== undefined && <Alert>{problem}</Alert>;
  const status = (
    <FormStatus
      {...(focusStatus === true && { ref, tabIndex: -1 })}
      actions={
        history !== undefined && (
          <Button
            disabled={feedback?.busy}
            onClick={reverse}
            variant="secondary"
          >
            {LISTS_COPY[history.kind]}
          </Button>
        )
      }
    >
      {feedback?.status}
    </FormStatus>
  );
  let content: ReactNode = (
    <div ref={ref} tabIndex={-1}>
      {status}
      {alert}
    </div>
  );
  if (focusStatus === true) {
    content = (
      <>
        {alert}
        {status}
      </>
    );
  }
  return <NoticeSlot fresh={fresh}>{content}</NoticeSlot>;
}

export { ListChangeNotice };
