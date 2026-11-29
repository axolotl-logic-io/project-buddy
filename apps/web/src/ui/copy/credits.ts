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
  soundCredit: (
    collectionLink: ReactNode,
    author: string,
    licenseLink: ReactNode,
  ): ReactNode[] => [
    "Sound effects from ",
    collectionLink,
    ` by ${author}, released under the `,
    licenseLink,
    ".",
  ],
  soundCollection: "The Essential Retro Video Game Sound Effects Collection",
  soundAuthor: "Juhani Junkala",
  soundLicense: "CC0 1.0 Universal Public Domain Dedication",
} as const;
