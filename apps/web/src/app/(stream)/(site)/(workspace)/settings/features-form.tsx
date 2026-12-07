"use client";

import { type JSX, useId } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { useFormAction } from "@/components/use-form-action.ts";
import { FEATURES_COPY } from "@/ui/copy/features.ts";
import { type SetFeaturesState, setFeaturesAction } from "./actions.ts";

const IDLE: SetFeaturesState = { kind: "idle" };

// The form that turns on the features that are off until the user chooses
// them, such as Rites. It opens with the saved choices, and says when it
// saved. Once it saves, its boxes start from what it saved, so the form's
// reset after saving keeps them.
export function FeaturesForm({
  ritesEnabled,
}: {
  readonly ritesEnabled: boolean;
}): JSX.Element {
  const { state, nativeAction, submit, pending, problem } = useFormAction(
    setFeaturesAction,
    IDLE,
  );
  const hintId = useId();
  let rites = ritesEnabled;
  let status = "";
  if (state.kind === "saved") {
    rites = state.ritesEnabled;
    status = FEATURES_COPY.saved;
  }
  return (
    <form
      action={nativeAction}
      onSubmit={submit}
      className="flex flex-col gap-3"
    >
      <div className="setting-choice">
        <label className="setting-choice-label">
          <input
            aria-describedby={hintId}
            defaultChecked={rites}
            name="rites"
            type="checkbox"
          />
          <span>{FEATURES_COPY.rites}</span>
        </label>
        <p className="setting-choice-hint" id={hintId}>
          {FEATURES_COPY.ritesHint}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button aria-busy={pending} disabled={pending} type="submit">
          {FEATURES_COPY.save}
        </Button>
        <FormStatus>{status}</FormStatus>
        {problem !== undefined && <Alert>{problem}</Alert>}
      </div>
    </form>
  );
}
