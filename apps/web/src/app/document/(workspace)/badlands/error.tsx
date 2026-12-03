"use client";

import type { ComponentProps, JSX } from "react";
import BadlandsError from "@/app/(stream)/(site)/(workspace)/badlands/error.tsx";

export default function CompleteBadlandsError(
  props: ComponentProps<typeof BadlandsError>,
): JSX.Element {
  return <BadlandsError {...props} />;
}
