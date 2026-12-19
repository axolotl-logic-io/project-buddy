import { type ComponentProps, type JSX, useCallback, useState } from "react";
import { SearchField } from "@/client/shared/ui/search-field.tsx";

function SearchFieldExample({
  value: initialValue,
  onValueChange,
  ...props
}: ComponentProps<typeof SearchField>): JSX.Element {
  const [value, setValue] = useState(initialValue);
  const changeValue = useCallback(
    (nextValue: string): void => {
      setValue(nextValue);
      onValueChange(nextValue);
    },
    [onValueChange],
  );

  return <SearchField {...props} value={value} onValueChange={changeValue} />;
}

export { SearchFieldExample };
