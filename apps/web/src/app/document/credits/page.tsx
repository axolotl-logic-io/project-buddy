import type { Metadata } from "next";
import type { JSX } from "react";
import CreditsPage from "@/app/(stream)/(site)/credits/page.tsx";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";

export const metadata: Metadata = {
  title: CREDITS_COPY.title,
};
export const instant = true;

export default function CompleteCreditsPage(): JSX.Element {
  return <CreditsPage />;
}
