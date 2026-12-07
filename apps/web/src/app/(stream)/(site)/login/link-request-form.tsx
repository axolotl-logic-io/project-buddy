"use client";

import {
  type JSX,
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  IDLE,
  type LinkRequestState,
} from "@/app/(stream)/(site)/login/link-request-state.ts";
import { Button } from "@/components/ui/button.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";

interface LinkRequestFormWords {
  readonly emailLabel: string;
  readonly send: string;
  readonly sending: string;
}

// The error the form's last answer found in field, if any.
function fieldError(state: LinkRequestState): string | undefined {
  if (state.kind === "invalid") {
    return state.message;
  }
  return undefined;
}

// The address to show again: React clears the form once the action ends.
function emailToShow(state: LinkRequestState): string {
  if (state.kind === "idle") {
    return "";
  }
  return state.email;
}

// What the status line says: that the request is on its way, then, once
// taken, to check her email.
function statusOf(
  state: LinkRequestState,
  pending: boolean,
  sending: string,
): string {
  if (pending) {
    return sending;
  }
  if (state.kind === "sent") {
    return state.message;
  }
  return "";
}

// An email-only request form for public login or sign-up.
export function LinkRequestForm({
  action,
  words,
  clearOnSent,
}: {
  readonly action: (
    state: LinkRequestState,
    formData: FormData,
  ) => Promise<LinkRequestState>;
  readonly words: LinkRequestFormWords;
  readonly clearOnSent?: boolean;
}): JSX.Element {
  const {
    state,
    nativeAction,
    submit: send,
    pending,
    problem,
  } = useFormAction(action, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  const [edited, setEdited] = useState<boolean>(false);
  const edit = useCallback((): void => {
    setEdited(true);
  }, []);
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      setEdited(false);
      send(event);
    },
    [send],
  );
  useEffect(() => {
    if (clearOnSent === true && state.kind === "sent" && !pending) {
      const field = formRef.current?.elements.namedItem("email");
      if (field instanceof HTMLElement) {
        field.focus();
      }
    }
  }, [clearOnSent, state, pending]);
  let email = emailToShow(state);
  if (clearOnSent === true && state.kind === "sent") {
    email = "";
  }
  return (
    <form
      ref={formRef}
      action={nativeAction}
      onInput={edit}
      onSubmit={submit}
      className="flex flex-col gap-5"
    >
      <TextField
        autoComplete="email"
        defaultValue={email}
        error={fieldError(state)}
        label={words.emailLabel}
        name="email"
        required={true}
        type="email"
      />
      {state.kind === "error" && <Alert>{state.message}</Alert>}
      {problem !== undefined && <Alert>{problem}</Alert>}
      <Button aria-busy={pending} disabled={pending} type="submit">
        {words.send}
      </Button>
      <FormStatus>
        {edited === false && statusOf(state, pending, words.sending)}
      </FormStatus>
    </form>
  );
}
