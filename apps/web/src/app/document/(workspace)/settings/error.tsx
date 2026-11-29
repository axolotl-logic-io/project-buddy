"use client";

import type { ComponentProps, JSX } from "react";
import SettingsError from "@/app/(stream)/(site)/(workspace)/settings/error.tsx";

export default function CompleteSettingsError(
  props: ComponentProps<typeof SettingsError>,
): JSX.Element {
  return <SettingsError {...props} />;
}
