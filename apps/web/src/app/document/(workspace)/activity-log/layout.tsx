import type { ComponentProps, JSX } from "react";
import RouteLayout from "@/app/(stream)/(site)/(workspace)/activity-log/layout.tsx";

export default function CompleteRouteLayout(
  props: ComponentProps<typeof RouteLayout>,
): JSX.Element {
  return <RouteLayout {...props} />;
}
