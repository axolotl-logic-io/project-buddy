import type { JSX, ReactNode } from "react";

// The content below the trail band. Quest pages share an inset from the
// quest frame. Features with a grid or a dock supply their own flow.
function PageWorkspace({
  as: Workspace = "div",
  inset = "none",
  flow,
  className = "",
  children,
}: {
  readonly as?: "article" | "div";
  readonly inset?: "none" | "quest" | "quest-without-bottom";
  readonly flow?: string;
  readonly className?: string;
  readonly children: ReactNode;
}): JSX.Element {
  let gutters = "";
  let layout = flow ?? "flex flex-col gap-4 sm:gap-6";
  if (inset !== "none") {
    gutters = "px-4 pt-6 sm:px-8 sm:pt-8";
    layout = flow ?? "flex flex-col gap-6";
    if (inset === "quest") {
      gutters += " pb-6 sm:pb-7";
    }
  }
  return (
    <Workspace
      data-page-workspace=""
      className={`relative min-w-0 ${gutters} ${layout} ${className}`}
    >
      {children}
    </Workspace>
  );
}

// A stack whose panels sit flush on the workspace's surface.
function WorkspaceContent({
  spacing = "gap-4",
  className = "",
  children,
}: {
  readonly spacing?: "gap-4" | "gap-6" | "gap-8";
  readonly className?: string;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div
      data-workspace-content=""
      className={`flex min-w-0 flex-col ${spacing} ${className}`}
    >
      {children}
    </div>
  );
}

export { PageWorkspace, WorkspaceContent };
