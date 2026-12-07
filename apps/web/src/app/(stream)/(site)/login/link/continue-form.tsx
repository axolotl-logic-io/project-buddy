"use client";

import {
  type ChangeEvent,
  type JSX,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { USER_NAME_MAX_LENGTH } from "@/accounts/user-name.ts";
import {
  type ContinueSignInState,
  continueSignInAction,
} from "@/app/(stream)/(site)/login/link/actions.ts";
import { TimeZoneField } from "@/components/time-zone-field.tsx";
import { Button } from "@/components/ui/button.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { SIGN_IN_DESTINATION_PARAMETER } from "@/routes.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { LINK_PAGE_COPY } from "@/ui/copy/login.ts";

const IDLE: ContinueSignInState = { kind: "idle" };
function continueSignIn(
  _previous: ContinueSignInState,
  form: FormData,
): Promise<ContinueSignInState> {
  return continueSignInAction(form);
}
function ContinueForm({
  token,
  destination,
  signup,
  timeZones,
}: {
  readonly token: string;
  readonly destination: string | undefined;
  readonly signup: boolean;
  // The time zones to choose from at sign-up.
  readonly timeZones: readonly string[];
}): JSX.Element {
  const [name, setName] = useState("");
  const changeName = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setName(event.currentTarget.value);
    },
    [],
  );
  const { state, nativeAction, submit, pending, problem } = useFormAction(
    continueSignIn,
    IDLE,
  );
  const nameRef = useRef<HTMLInputElement>(null);
  // Continue is disabled while it runs, which drops its focus; a refused
  // name takes focus, so its error, which describes the field, is read.
  useEffect(() => {
    if (state.kind === "invalid") {
      nameRef.current?.focus();
    }
  }, [state]);
  let error: string | undefined;
  if (state.kind === "invalid") {
    error = state.message;
  }
  return (
    <form
      action={nativeAction}
      onSubmit={submit}
      className="flex flex-col gap-4"
    >
      <input name="token" type="hidden" value={token} />
      {destination !== undefined && (
        <input
          name={SIGN_IN_DESTINATION_PARAMETER}
          type="hidden"
          value={destination}
        />
      )}
      {signup === true && (
        <TextField
          ref={nameRef}
          label={ACCOUNT_COPY.nameLabel}
          name="name"
          value={name}
          onChange={changeName}
          autoComplete="name"
          required={true}
          maxLength={USER_NAME_MAX_LENGTH}
          error={error}
        />
      )}
      {signup === true && <TimeZoneField choices={timeZones} />}
      {problem !== undefined && <Alert>{problem}</Alert>}
      <Button type="submit" aria-busy={pending} disabled={pending}>
        {LINK_PAGE_COPY.continue}
      </Button>
    </form>
  );
}

export { ContinueForm };
