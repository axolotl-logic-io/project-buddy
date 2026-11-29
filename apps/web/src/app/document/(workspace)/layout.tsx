import type { ComponentProps, JSX } from "react";
import WorkspaceLayout from "@/app/(stream)/(site)/(workspace)/layout.tsx";

export default function CompleteWorkspaceLayout(
  props: ComponentProps<typeof WorkspaceLayout>,
): JSX.Element {
  return <WorkspaceLayout {...props} />;
}
