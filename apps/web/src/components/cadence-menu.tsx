"use client";

import { type JSX, type RefObject, useCallback, useRef } from "react";
import {
  ActionsMenu,
  MenuAction,
  MenuSeparator,
} from "@/components/ui/actions-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useWideScreen } from "@/components/use-wide-screen.ts";
import { CADENCES, type Cadence } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";

const ONE_OFF = "one-off";

function RepeatAction({
  cadence,
  onRepeat,
  radio = false,
}: {
  readonly cadence: Cadence;
  readonly onRepeat: (cadence: Cadence) => void;
  readonly radio?: boolean;
}): JSX.Element {
  const repeat = useCallback((): void => {
    onRepeat(cadence);
  }, [cadence, onRepeat]);
  let value: Cadence | undefined;
  if (radio === true) {
    value = cadence;
  }
  return (
    <MenuAction icon="repeat" onSelect={repeat} value={value}>
      {CADENCE_COPY.repeat(cadence)}
    </MenuAction>
  );
}

// Chooses how new tasks are added. A choice returns focus to the entry
// field, while dismissing the menu uses the standard menu focus behavior.
// In a dialog, portal renders the menu outside the dialog's panel, which
// would clip it, and startAligned lines the menu up with the button's
// start on every screen, as the button starts the dialog's row.
function CadenceMenu({
  cadence,
  onChange,
  inputRef,
  disabled,
  portal = false,
  startAligned = false,
  inAddBox = false,
}: {
  readonly cadence: Cadence | undefined;
  readonly onChange: (cadence: Cadence | undefined) => void;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly disabled: boolean;
  readonly portal?: boolean;
  readonly startAligned?: boolean;
  readonly inAddBox?: boolean;
}): JSX.Element {
  const selectedRef = useRef<boolean>(false);
  const choose = useCallback(
    (next: Cadence | undefined): void => {
      selectedRef.current = true;
      onChange(next);
    },
    [onChange],
  );
  const oneOff = useCallback((): void => {
    choose(undefined);
  }, [choose]);
  const focusAfterClose = useCallback(
    (event: Event): void => {
      if (selectedRef.current) {
        selectedRef.current = false;
        event.preventDefault();
        inputRef.current?.focus();
      }
    },
    [inputRef],
  );
  const label = CADENCE_COPY.choice(cadence);
  const wide = useWideScreen();
  let align: "start" | "end" = "start";
  if (wide && startAligned !== true) {
    align = "end";
  }
  let triggerLayout = "";
  if (inAddBox === true) {
    triggerLayout =
      "max-sm:col-span-2 justify-start font-normal data-[recurring=false]:bg-field";
  }
  return (
    <ActionsMenu
      label={CADENCE_COPY.menu(label)}
      onCloseAutoFocus={focusAfterClose}
      menu="picker"
      align={align}
      selection={cadence ?? ONE_OFF}
      portal={portal}
      trigger={
        <Button
          variant="secondary"
          className={`data-[recurring=true]:border-primary data-[recurring=true]:bg-secondary-surface data-[recurring=true]:font-semibold ${triggerLayout}`}
          aria-label={CADENCE_COPY.menu(label)}
          data-recurring={cadence !== undefined}
          disabled={disabled}
        >
          {cadence !== undefined && <Icon name="repeat" />}
          {label}
          <Icon className="ms-auto size-4" line="glyph" name="chevron-down" />
        </Button>
      }
    >
      <MenuAction onSelect={oneOff} value={ONE_OFF}>
        {CADENCE_COPY.choice(undefined)}
      </MenuAction>
      <MenuSeparator />
      {CADENCES.map((option) => (
        <RepeatAction
          cadence={option}
          onRepeat={choose}
          radio={true}
          key={option}
        />
      ))}
    </ActionsMenu>
  );
}

export { CadenceMenu, RepeatAction };
