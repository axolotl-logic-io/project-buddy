import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import ActivityLogPage from "@/app/(stream)/(site)/(workspace)/activity-log/page.tsx";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";

export const metadata: Metadata = { title: ACTIVITY_LOG_COPY.title };
export const instant = true;

export default function CompleteActivityLogPage(
  props: ComponentProps<typeof ActivityLogPage>,
): JSX.Element {
  return <ActivityLogPage {...props} />;
}
