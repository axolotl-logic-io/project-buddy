import type { ComponentProps, JSX } from "react";
import RouteLayout from "@/app/(stream)/(site)/(workspace)/settings/layout.tsx";

export default function CompleteRouteLayout(
  props: ComponentProps<typeof RouteLayout>,
): JSX.Element {
  return <RouteLayout {...props} />;
}
