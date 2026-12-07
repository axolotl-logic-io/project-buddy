"use client";

import { type ChangeEvent, type JSX, useId } from "react";
import {
  chooseSound,
  SOUND_KINDS,
  type SoundKind,
  useSoundChoices,
} from "@/sounds/sound-effects.ts";
import { SOUNDS_COPY } from "@/ui/copy/sounds.ts";

function chooseSoundOf(event: ChangeEvent<HTMLInputElement>): void {
  chooseSound(event.currentTarget.name, event.currentTarget.checked);
}

function SoundSwitch({
  kind,
  on,
}: {
  readonly kind: SoundKind;
  readonly on: boolean;
}): JSX.Element {
  const hintId = useId();
  return (
    <div className="setting-choice">
      <label className="setting-choice-label">
        <span>{SOUNDS_COPY.kinds[kind]}</span>
        <input
          aria-checked={on}
          aria-describedby={hintId}
          checked={on}
          className="switch"
          name={kind}
          onChange={chooseSoundOf}
          role="switch"
          type="checkbox"
        />
      </label>
      <p className="setting-choice-hint" id={hintId}>
        {SOUNDS_COPY.hints[kind]}
      </p>
    </div>
  );
}

// A switch for each kind of sound, or just those in kinds, applied at once
// and remembered in this browser. In Settings the section's heading names
// them, so their legend is for screen readers alone.
function SoundChoices({
  kinds = SOUND_KINDS,
  settings = false,
}: {
  readonly kinds?: readonly SoundKind[];
  readonly settings?: boolean;
}): JSX.Element {
  const choices = useSoundChoices();
  let legendClass = "panel-label";
  if (settings === true) {
    legendClass = "sr-only";
  }
  return (
    <fieldset className="sound-choices">
      <legend className={legendClass}>{SOUNDS_COPY.heading}</legend>
      {kinds.map((kind) => (
        <SoundSwitch key={kind} kind={kind} on={choices[kind]} />
      ))}
    </fieldset>
  );
}

export { SoundChoices };
