import type { Metadata, Viewport } from "next";
import type { JSX } from "react";
import { SignedInHeader } from "@/components/signed-in-header.tsx";
import RootLayout from "./layout.tsx";
import NotFound from "./not-found.tsx";
import { SITE_METADATA, SITE_VIEWPORT } from "./site-metadata.ts";

export const metadata: Metadata = SITE_METADATA;
export const viewport: Viewport = SITE_VIEWPORT;
export const instant = false;

// An unmatched address has no destination header slot.
export default function GlobalNotFound(): JSX.Element {
  return (
    <RootLayout header={<SignedInHeader />}>
      <NotFound />
    </RootLayout>
  );
}
