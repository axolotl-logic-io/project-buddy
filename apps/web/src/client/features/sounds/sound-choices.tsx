"use client";

import type { ChangeEvent, JSX } from "react";
import { chooseSound, useSoundChoices } from "@/client/shared/sound-effects.ts";
import {
  SOUND_KINDS,
  type SoundKind,
} from "@/shared/domain/sounds/sound-kinds.ts";
import { SOUNDS_COPY } from "@/shared/presentation/copy/sounds.ts";
import { PanelLabel } from "@/shared/presentation/ui/panel-section.tsx";
import { SettingChoice } from "@/shared/presentation/ui/setting-choice.tsx";

function chooseSoundOf(event: ChangeEvent<HTMLInputElement>): void {
  chooseSound(event.currentTarget.name, event.currentTarget.checked);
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
  let legend = <PanelLabel as="legend">{SOUNDS_COPY.heading}</PanelLabel>;
  let choicesClass = "mt-3 gap-1";
  if (settings === true) {
    legend = <legend className="sr-only">{SOUNDS_COPY.heading}</legend>;
    choicesClass = "gap-2";
  }
  return (
    <fieldset className={`flex max-w-md flex-col border-0 p-0 ${choicesClass}`}>
      {legend}
      {kinds.map((kind) => (
        <SettingChoice
          checked={choices[kind]}
          framed={settings !== true}
          hint={SOUNDS_COPY.hints[kind]}
          key={kind}
          kind="switch"
          label={SOUNDS_COPY.kinds[kind]}
          name={kind}
          onChange={chooseSoundOf}
        />
      ))}
    </fieldset>
  );
}

export { SoundChoices };
