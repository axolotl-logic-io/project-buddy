import {
  type SubmitEvent,
  startTransition,
  useActionState,
  useCallback,
} from "react";
import { requestFormReset } from "react-dom";
import { updatingMessage } from "@/errors/action-error.ts";

// Keep the native Server Action available before hydration. After hydration
// submit without React's automatic form reset, so a paused save keeps the
// live form values. Reset after a regular action result as React would.
function useFormAction<State>(
  action: (previous: Awaited<State>, form: FormData) => Promise<State>,
  initial: Awaited<State>,
  keepDraft = false,
): {
  readonly state: Awaited<State>;
  readonly nativeAction: (form: FormData) => void;
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly pending: boolean;
  readonly problem: string | undefined;
} {
  const [nativeState, nativeAction] = useActionState(action, initial);
  const [result, dispatch, pending] = useActionState(
    async (
      previous: { readonly state: Awaited<State>; readonly problem?: string },
      {
        form,
        data,
      }: { readonly form: HTMLFormElement; readonly data: FormData },
    ): Promise<{
      readonly state: Awaited<State>;
      readonly problem?: string;
    }> => {
      try {
        const state = await action(previous.state, data);
        if (!keepDraft) {
          startTransition(() => {
            requestFormReset(form);
          });
        }
        return { state };
      } catch (error) {
        const problem = updatingMessage(error);
        if (problem === undefined) {
          throw error;
        }
        return { state: initial, problem };
      }
    },
    { state: nativeState },
  );
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form, event.nativeEvent.submitter);
      startTransition(() => {
        dispatch({ form, data });
      });
    },
    [dispatch],
  );
  return {
    state: result.state,
    problem: result.problem,
    nativeAction,
    submit,
    pending,
  };
}

export { useFormAction };
