import type { ComponentProps, JSX } from "react";

import { FIELD_CONTROL } from "@/components/ui/field-control-classes.ts";

function TextInput({
  className = "",
  ...props
}: ComponentProps<"input">): JSX.Element {
  return <input {...props} className={`${FIELD_CONTROL} ${className}`} />;
}

function TextArea({
  className = "",
  ...props
}: ComponentProps<"textarea">): JSX.Element {
  return <textarea {...props} className={`${FIELD_CONTROL} ${className}`} />;
}

export { TextArea, TextInput };
