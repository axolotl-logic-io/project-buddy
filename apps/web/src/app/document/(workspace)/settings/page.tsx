import type { Metadata } from "next";
import type { JSX } from "react";
import SettingsPage from "@/app/(stream)/(site)/(workspace)/settings/page.tsx";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";

export const metadata: Metadata = { title: SETTINGS_COPY.title };
export const instant = true;

export default function CompleteSettingsPage(): JSX.Element {
  return <SettingsPage />;
}
