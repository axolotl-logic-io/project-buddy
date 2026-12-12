// Soft fantasy sound effects, from three CC BY 4.0 packs (Credits and
// /licenses/sound-effects.txt). Each sound belongs to a kind that the user
// switches on or off, and this browser keeps their choices. A sound that
// the browser refuses to play, or that fails to load, changes nothing else.
// Only the browser imports this module's players.
import { z } from "zod";
import {
  createBrowserPreferences,
  parsePreferenceJson,
  useBrowserPreference,
} from "@/browser-preferences.ts";
import { circleAt, EVENT_KIND_WEIGHTS } from "@/experience/experience.ts";

// The kinds of sound the user switches on or off.
const SOUND_KINDS = ["timer", "experience"] as const;
type SoundKind = (typeof SOUND_KINDS)[number];

const SOUND_EFFECTS = [
  "break-begins",
  "work-begins",
  "small-gain",
  "middle-gain",
  "large-gain",
  "circle-reached",
] as const;
type SoundEffect = (typeof SOUND_EFFECTS)[number];

// The sounds a gain in experience plays.
type ExperienceSound = Extract<
  SoundEffect,
  "small-gain" | "middle-gain" | "large-gain" | "circle-reached"
>;

// A sound's file in public/sounds/, which the licence notice names, its
// kind and how loudly it plays, from 0 to 1. The volumes even out the
// files' own loudness: the timer's sounds carry from a background tab, a
// gain plays softer, a bigger gain a little louder, and a new circle as
// loudly as a break.
interface Sound {
  readonly file: string;
  readonly kind: SoundKind;
  readonly volume: number;
}

const SOUNDS: Readonly<Record<SoundEffect, Sound>> = {
  "break-begins": {
    file: "/sounds/harp-2-descending.m4a",
    kind: "timer",
    volume: 0.55,
  },
  "work-begins": {
    file: "/sounds/halloween-stingers-bell-toll.m4a",
    kind: "timer",
    volume: 0.3,
  },
  "small-gain": {
    file: "/sounds/ui-single-set-2-01.m4a",
    kind: "experience",
    volume: 0.35,
  },
  "middle-gain": {
    file: "/sounds/ui-single-swell-up-set-2-01.m4a",
    kind: "experience",
    volume: 0.35,
  },
  "large-gain": {
    file: "/sounds/harp-1-ascending.m4a",
    kind: "experience",
    volume: 0.55,
  },
  "circle-reached": {
    file: "/sounds/miscellaneous-1-atmospheric.m4a",
    kind: "experience",
    volume: 0.45,
  },
};

// Which kinds are on. A new visitor hears the timer and no experience
// sounds.
type SoundChoices = Readonly<Record<SoundKind, boolean>>;

const DEFAULT_SOUND_CHOICES: SoundChoices = { timer: true, experience: false };

const STORAGE_KEY = "sounds";

const SOUND_KIND = z.enum(SOUND_KINDS);

const STORED_CHOICES = z.object({
  timer: z.boolean().catch(DEFAULT_SOUND_CHOICES.timer),
  experience: z.boolean().catch(DEFAULT_SOUND_CHOICES.experience),
});

// The sound for a gain from experience `before` to `after`: a slow swell
// when it reaches a new circle, otherwise a chime that grows with the gain.
// The ranges follow the event weights: less than a check-off is worth, less
// than a completed quest is worth, and the rest. No gain plays nothing.
function experienceSound(
  before: number,
  after: number,
): ExperienceSound | undefined {
  const gain = after - before;
  if (gain <= 0) {
    return undefined;
  }
  if (circleAt(after) > circleAt(before)) {
    return "circle-reached";
  }
  if (gain < EVENT_KIND_WEIGHTS["checking-off"]) {
    return "small-gain";
  }
  if (gain < EVENT_KIND_WEIGHTS["completing-quests"]) {
    return "middle-gain";
  }
  return "large-gain";
}

const preferences = createBrowserPreferences(
  (stored): SoundChoices =>
    STORED_CHOICES.safeParse(parsePreferenceJson(stored)).data ??
    DEFAULT_SOUND_CHOICES,
  "stored",
);

function useSoundChoices(): SoundChoices {
  return useBrowserPreference(preferences, STORAGE_KEY);
}

// Switches kind on or off for this browser. An unknown kind, or a browser
// that refuses to keep the choice, changes nothing.
function chooseSound(kind: string, on: boolean): void {
  if (!SOUND_KIND.safeParse(kind).success) {
    return;
  }
  preferences.write(
    STORAGE_KEY,
    JSON.stringify({
      ...preferences.decode(preferences.snapshot(STORAGE_KEY)),
      [kind]: on,
    }),
  );
}

function stayQuiet(): void {
  // The browser refused, as before the user has acted on the page, or the
  // file failed to load. The page shows what the sound would have said.
}

// Plays effect if its kind is on. Nothing plays for undefined.
function playSound(effect: SoundEffect | undefined): void {
  if (effect === undefined) {
    return;
  }
  const { file, kind, volume } = SOUNDS[effect];
  if (!preferences.decode(preferences.snapshot(STORAGE_KEY))[kind]) {
    return;
  }
  try {
    const audio = new Audio(file);
    audio.volume = volume;
    audio.play().catch(stayQuiet);
  } catch {
    stayQuiet();
  }
}

export {
  chooseSound,
  experienceSound,
  playSound,
  SOUND_KINDS,
  SOUNDS,
  type SoundEffect,
  type SoundKind,
  useSoundChoices,
};
