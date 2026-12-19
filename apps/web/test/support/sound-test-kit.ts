// For the browser tests: the sound effects the page plays, by file, heard
// at the browser's media boundary rather than played aloud.
import { vi } from "vitest";
import { SOUNDS, type SoundEffect } from "@/client/shared/sound-effects.ts";

// Starts listening and returns the effects played since, in order. A file
// that is no sound effect is listed by its address.
function listenForSounds(): () => readonly string[] {
  const played: string[] = [];
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
    function recordPlay(this: HTMLMediaElement): Promise<void> {
      const { pathname } = new URL(this.src);
      const effect = Object.entries(SOUNDS).find(
        ([, { file }]) => file === pathname,
      );
      played.push(effect?.[0] ?? pathname);
      return Promise.resolve();
    },
  );
  return (): readonly string[] => [...played];
}

// The effects as listenForSounds lists them, for comparing.
function effects(...names: readonly SoundEffect[]): readonly string[] {
  return names;
}

export { effects, listenForSounds };
