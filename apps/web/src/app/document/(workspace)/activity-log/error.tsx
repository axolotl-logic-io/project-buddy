"use client";

import type { ComponentProps, JSX } from "react";
import ActivityLogError from "@/app/(stream)/(site)/(workspace)/activity-log/error.tsx";

export default function CompleteActivityLogError(
  props: ComponentProps<typeof ActivityLogError>,
): JSX.Element {
  return <ActivityLogError {...props} />;
}
