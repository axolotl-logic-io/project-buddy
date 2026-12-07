"use client";

import {
  type ComponentProps,
  type JSX,
  type ReactNode,
  useCallback,
  useId,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { formatCount } from "@/ui/copy/count.ts";

function DialogStepMarks({
  label,
  steps,
  current,
}: {
  readonly label: string;
  readonly steps: readonly string[];
  readonly current: number;
}): JSX.Element {
  return (
    <ol className="dialog-steps" aria-label={label}>
      {steps.map((name, index) => {
        let mark: "step" | undefined;
        if (index === current) {
          mark = "step";
        }
        return (
          <li key={name} className="dialog-step" aria-current={mark}>
            <span className="dialog-step-number" aria-hidden="true">
              {formatCount(index + 1)}
            </span>
            {name}
          </li>
        );
      })}
    </ol>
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
  if (contents !== undefined) {
    label = name;
    description = `${id}-hint ${id}-contents`;
  }
  return (
    <label className={`dialog-choice ${className}`}>
      <input
        aria-label={label}
        aria-describedby={description}
        type="radio"
        name={group}
        value={value}
        checked={checked}
        onChange={choose}
      />
      <Icon className="dialog-choice-icon" name={icon} />
      <span className="dialog-choice-text">
        <span className="dialog-choice-name">{name}</span>
        <span className="dialog-choice-hint" id={`${id}-hint`}>
          {hint}
        </span>
        {contents !== undefined && (
          <span className="dialog-choice-contents" id={`${id}-contents`}>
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
  return (
    <div className="dialog-step-foot">
      {onBack !== undefined && (
        <Button variant="quiet" className="dialog-step-back" onClick={onBack}>
          <Icon name="chevron-left" />
          {backLabel}
        </Button>
      )}
      {children}
    </div>
  );
}

export { DialogChoice, DialogStepFoot, DialogStepMarks };
