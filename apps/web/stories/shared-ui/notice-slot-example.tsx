import { type JSX, useCallback, useState } from "react";
import { Button } from "@/client/shared/ui/button.tsx";
import { NoticeSlot } from "@/client/shared/ui/notice-slot.tsx";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import { TALLIES_COPY } from "@/shared/presentation/copy/tallies.ts";
import { FormStatus } from "@/shared/presentation/ui/form-message.tsx";

function TallyNotice({
  initial,
  followingContent,
}: {
  readonly followingContent: string;
  readonly initial: "form" | "saved";
}): JSX.Element {
  const [state, setState] = useState<"form" | "saved" | "dismissed">(initial);
  const save = useCallback((): void => {
    setState("saved");
  }, []);
  const dismiss = useCallback((): void => {
    setState("dismissed");
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <NoticeSlot>
        {state === "form" && (
          <div className="flex flex-col items-start gap-3">
            <label>
              {TALLIES_COPY.incrementBy("Words written")}
              <input defaultValue="1" type="number" />
            </label>
            <Button onClick={save}>{TALLIES_COPY.save}</Button>
          </div>
        )}
        <FormStatus
          actions={
            state === "saved" && (
              <Button onClick={dismiss} variant="secondary">
                {SITE_COPY.closeNotification}
              </Button>
            )
          }
        >
          {state === "saved" && TALLIES_COPY.saved}
        </FormStatus>
      </NoticeSlot>
      <p>{followingContent}</p>
    </div>
  );
}

export { TallyNotice };
