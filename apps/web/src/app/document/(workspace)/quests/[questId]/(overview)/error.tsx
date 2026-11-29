"use client";

import type { ComponentProps, JSX } from "react";
import SegmentError from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/error.tsx";

export default function CompleteSegmentError(
  props: ComponentProps<typeof SegmentError>,
): JSX.Element {
  return <SegmentError {...props} />;
}
