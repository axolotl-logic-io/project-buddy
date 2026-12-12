"use client";

import {
  type ComponentProps,
  createContext,
  type JSX,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
} from "react";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { formatCount } from "@/ui/copy/count.ts";

const STEP_LAYOUT = "flex flex-col gap-4";
interface Back {
  readonly label: string;
  readonly run: () => void;
}
const StepBackContext = createContext<Back | undefined>(undefined);
StepBackContext.displayName = "Dialog Step Back";

function StepMark({ className }: { readonly className: string }): JSX.Element {
  return (
    <span
      aria-hidden={true}
      className={`size-rule-mark shrink-0 rotate-45 bg-header-gold ${className}`}
    />
  );
}

function DialogStepForm(props: ComponentProps<"form">): JSX.Element {
  return <form {...props} className={STEP_LAYOUT} />;
}

function DialogChoices({
  className,
  label,
  children,
  role,
}: {
  readonly className: string;
  readonly label: string;
  readonly children: ReactNode;
  readonly role?: "radiogroup";
}): JSX.Element {
  const layout = `m-0 grid border-0 p-0 ${className}`;
  if (role === "radiogroup") {
    return (
      <div aria-label={label} className={layout} role="radiogroup">
        {children}
      </div>
    );
  }
  return (
    <fieldset className={layout}>
      <legend className="sr-only">{label}</legend>
      {children}
    </fieldset>
  );
}

// Focus the active choice, the name field or the step's first action.
function focusDialogStepStart(
  step: HTMLElement | null,
  otherField = "button",
): void {
  for (const selector of [
    "input:checked",
    "input:not([type])",
    otherField,
    "button",
  ]) {
    const control = step?.querySelector<HTMLElement>(selector);
    if (control) {
      control.focus();
      return;
    }
  }
}

function StepDialog({
  label,
  steps,
  current,
  children,
  back,
  focusFirstStep = false,
  firstField,
  open,
  ...dialog
}: Omit<ComponentProps<typeof FormDialog>, "onOpenAutoFocus"> & {
  readonly label: string;
  readonly steps: readonly string[];
  readonly current: number;
  readonly back?: Back | undefined;
  readonly focusFirstStep?: boolean;
  readonly firstField?: string;
}): JSX.Element {
  const stepRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef(current);
  useEffect(() => {
    if (previousRef.current === current) {
      return;
    }
    previousRef.current = current;
    if (open === true) {
      focusDialogStepStart(stepRef.current, firstField);
    }
  }, [current, open, firstField]);
  const focusOnOpen = useCallback(
    (event: Event): void => {
      if (focusFirstStep === true && current === 0) {
        event.preventDefault();
        focusDialogStepStart(stepRef.current, firstField);
      }
    },
    [current, firstField, focusFirstStep],
  );
  return (
    <FormDialog {...dialog} open={open} onOpenAutoFocus={focusOnOpen}>
      <div className={STEP_LAYOUT} data-dialog-steps="" ref={stepRef}>
        <ol
          className="font-(family-name:--label-font) all-small-caps -mt-1 flex list-none items-center gap-2 p-0 font-semibold text-muted text-sm tracking-(--label-tracking)"
          aria-label={label}
        >
          {steps.map((name, index) => {
            let mark: "step" | undefined;
            let number = "border-current";
            if (index === current) {
              mark = "step";
              number = "border-(--rubric) bg-(--rubric) text-field";
            }
            return (
              <li
                key={name}
                className="inline-flex items-center gap-1.5 aria-[current=step]:text-foreground"
                aria-current={mark}
              >
                {index > 0 && <StepMark className="me-1" />}
                <span
                  className={`normal-caps inline-grid size-4.5 place-items-center rounded-full border text-step-number leading-none tracking-normal ${number}`}
                  aria-hidden="true"
                >
                  {formatCount(index + 1)}
                </span>
                {name}
              </li>
            );
          })}
        </ol>
        <StepBackContext value={back}>{children}</StepBackContext>
      </div>
    </FormDialog>
  );
}

function DialogChoice<Value extends string>({
  group,
  value,
  checked,
  name,
  hint,
  icon,
  contents,
  className = "",
  onChoose,
}: {
  readonly group: string;
  readonly value: Value;
  readonly checked: boolean;
  readonly name: string;
  readonly hint: string;
  readonly icon: ComponentProps<typeof Icon>["name"];
  readonly contents?: string;
  readonly className?: string;
  readonly onChoose: (value: Value) => void;
}): JSX.Element {
  const id = useId();
  const choose = useCallback((): void => {
    onChoose(value);
  }, [onChoose, value]);
  let label: string | undefined;
  let description: string | undefined;
  let layout = "flex-col gap-1 px-2 pt-3 pb-2.5 text-center";
  let hintSize = "text-xs";
  if (contents !== undefined) {
    label = name;
    description = `${id}-hint ${id}-contents`;
    layout = "flex-row gap-2.5 p-3 text-start";
    hintSize = "text-dense";
  }
  return (
    <label
      className={`relative flex min-h-(--target-size) cursor-pointer items-center rounded-control border border-line/45 bg-field hover:border-primary has-checked:inset-ring has-checked:inset-ring-line has-checked:border-line has-checked:bg-secondary-surface has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-offset-(--focus-offset) ${layout} ${className}`}
    >
      <input
        aria-label={label}
        aria-describedby={description}
        type="radio"
        name={group}
        value={value}
        checked={checked}
        onChange={choose}
        className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-control opacity-0"
      />
      <Icon className="text-line" line="glyph" name={icon} size="choice" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-heading font-semibold leading-tight">
          {checked === true && (
            <StepMark className="me-1.5 inline-block align-middle" />
          )}
          {name}
        </span>
        <span
          className={`text-muted leading-snug ${hintSize}`}
          id={`${id}-hint`}
        >
          {hint}
        </span>
        {contents !== undefined && (
          <span
            className="mt-0.5 font-bold text-dense text-foreground"
            id={`${id}-contents`}
          >
            {contents}
          </span>
        )}
      </span>
    </label>
  );
}

function DialogStepFoot({
  children,
  backLabel,
  onBack,
}: {
  readonly children?: ReactNode;
  readonly backLabel?: string;
  readonly onBack?: (() => void) | undefined;
}): JSX.Element {
  const back = use(StepBackContext);
  const goBack = onBack ?? back?.run;
  return (
    <div className="sticky bottom-0 z-10 mt-1 flex flex-wrap items-center justify-end gap-2 border-line/30 border-t bg-surface pt-3">
      {goBack !== undefined && (
        <Button variant="quiet" className="me-auto" onClick={goBack}>
          <Icon name="chevron-left" />
          {backLabel ?? back?.label}
        </Button>
      )}
      {children}
    </div>
  );
}

export {
  DialogChoice,
  DialogChoices,
  DialogStepFoot,
  DialogStepForm,
  StepDialog,
};
