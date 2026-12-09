"use client";

import { type JSX, useCallback, useState } from "react";
import { DEFAULT_TIME_ZONE, localTimeZone } from "@/accounts/time-zone.ts";
import { SelectField } from "@/components/ui/field.tsx";
import { useHydrated, useSettling } from "@/components/use-hydrated.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";

// The time zone field, named timeZone in its form. With no saved time zone,
// it starts at the browser's own once hydrated, and at UTC before then or
// when the browser's isn't a choice.
function TimeZoneField({
  choices,
  saved,
  error,
}: {
  readonly choices: readonly string[];
  readonly saved?: string | undefined;
  readonly error?: string | undefined;
}): JSX.Element {
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const isHydrated = useHydrated();
  const settling = useSettling();
  const choose = useCallback((timeZone: string): void => {
    setChosen(timeZone);
  }, []);
  let value = chosen ?? saved;
  if (value === undefined && isHydrated) {
    value = localTimeZone(choices);
  }
  return (
    <SelectField
      label={ACCOUNT_COPY.timeZoneLabel}
      hint={ACCOUNT_COPY.timeZoneHint}
      error={error}
      data-settling={settling}
      name="timeZone"
      value={value ?? DEFAULT_TIME_ZONE}
      onValueChange={choose}
      options={choices.map((name) => ({
        value: name,
        label: name.replaceAll("_", " "),
      }))}
    />
  );
}

export { TimeZoneField };
