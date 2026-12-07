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

export { focusDialogStepStart };
