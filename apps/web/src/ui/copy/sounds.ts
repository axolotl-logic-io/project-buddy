import type { SoundKind } from "@/sounds/sound-effects.ts";

// The words for the sound effects' switches, in Settings and Timer
// preferences.
export const SOUNDS_COPY = {
  heading: "Sounds",
  kinds: {
    timer: "Timer sounds",
    experience: "Experience sounds",
  } satisfies Readonly<Record<SoundKind, string>>,
  hints: {
    timer: "A sound as each work period and break begins.",
    experience:
      "Coins for experience earned, more for a bigger gain, and a fanfare for a new circle.",
  } satisfies Readonly<Record<SoundKind, string>>,
} as const;
