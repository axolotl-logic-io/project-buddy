import type { JSX, ReactNode } from "react";
import { PageFrame } from "@/components/ui/page-frame.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";

export default function RouteLayout({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <PageFrame>
      <PageWorkspace>{children}</PageWorkspace>
    </PageFrame>
  );
}
