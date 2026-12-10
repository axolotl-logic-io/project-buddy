// The text of the Credits page.
import type { ReactNode } from "react";
import { pageTitle } from "./site.ts";

export const CREDITS_COPY = {
  title: pageTitle("Credits"),
  heading: "Credits",
  // The link to the page in the site panel, on every page.
  panelLink: "Credits",
  // A sentence that contains a link is a function of the link, so the
  // sentence reads whole here and its spacing stays in the sentence. Elements
  // passed in need keys, because the sentence comes back as a list.
  iconCredit: (libraryLink: ReactNode, licenseLink: ReactNode): ReactNode[] => [
    "Place icons by ",
    libraryLink,
    ", licensed under the ",
    licenseLink,
    ".",
  ],
  iconLibrary: "Lucide",
  iconLicense: "ISC License",
  // The packs, each a link and its author, run as a list: "A, B and C".
  soundCredit: (
    packs: readonly ReactNode[],
    licenseLink: ReactNode,
  ): ReactNode[] => [
    "Sound effects from ",
    ...packs.flatMap((pack, index): ReactNode[] => {
      if (index === 0) {
        return [pack];
      }
      if (index === packs.length - 1) {
        return [" and ", pack];
      }
      return [", ", pack];
    }),
    ", licensed under the ",
    licenseLink,
    ".",
  ],
  soundPack: (packLink: ReactNode, author: string): ReactNode[] => [
    packLink,
    ` by ${author}`,
  ],
  soundPacks: [
    {
      title: "Fantasy Sound Effects",
      author: "ivy",
      href: "https://ivyism.itch.io/fantasy-pack",
    },
    {
      title: "UI Utility Pack Vol 1",
      author: "JC Sounds",
      href: "https://opengameart.org/content/jc-sounds-ui-utility-pack-vol-1",
    },
    {
      title: "Packsmithy SFX sampler",
      author: "Packsmithy (packsmithy.com)",
      href: "https://opengameart.org/content/packsmithy-sfx-sampler-30-synthesised-sound-effects-ui-retro-horror-sci-fi-glitch",
    },
  ],
  soundLicense: "Creative Commons Attribution 4.0 International License",
  artCredit: (sourceLink: ReactNode, licenseLink: ReactNode): ReactNode[] => [
    "Monster and badge art by Lorc, Cathelineau and Delapouite, from ",
    sourceLink,
    ", licensed under the ",
    licenseLink,
    ".",
  ],
  artDrawings:
    "Lorc drew Skull Crack, Leaky Skull, Fanged Skull, Grim Reaper, Spectre, Crowned Skull, Sprint and Quill and Ink. Delapouite drew Alarm Clock. The license notice lists artwork used in past fights.",
  artSource: "https://game-icons.net",
  artSourceName: "game-icons.net",
  artLicense: "Creative Commons Attribution 3.0 Unported License",
} as const;
