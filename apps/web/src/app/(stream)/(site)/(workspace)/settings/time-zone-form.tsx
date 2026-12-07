"use client";

import type { JSX } from "react";
import { TimeZoneField } from "@/components/time-zone-field.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { type SetTimeZoneState, setTimeZoneAction } from "./actions.ts";

const IDLE: SetTimeZoneState = { kind: "idle" };

// The form that changes the time zone whose midnight starts the user's
// quest days. It opens at the saved time zone, and says when it saved.
export function TimeZoneForm({
  saved,
  choices,
}: {
  readonly saved: string;
  readonly choices: readonly string[];
}): JSX.Element {
  const { state, nativeAction, submit, pending, problem } = useFormAction(
    setTimeZoneAction,
    IDLE,
  );
  let error: string | undefined;
  if (state.kind === "invalid") {
    error = state.message;
  }
  let status = "";
  if (state.kind === "saved") {
    status = ACCOUNT_COPY.timeZoneSaved;
  }
  return (
    <form
      action={nativeAction}
      onSubmit={submit}
      className="flex flex-col gap-3"
    >
      <TimeZoneField choices={choices} saved={saved} error={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button aria-busy={pending} disabled={pending} type="submit">
          {ACCOUNT_COPY.saveTimeZone}
        </Button>
        <FormStatus>{status}</FormStatus>
        {problem !== undefined && <Alert>{problem}</Alert>}
      </div>
    </form>
  );
}
