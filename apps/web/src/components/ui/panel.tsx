import type { ComponentPropsWithoutRef, JSX } from "react";
import { FRAME_CLASSES } from "@/components/ui/frame-classes.ts";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";

// A framed surface for content that needs its own panel on the page.
function Panel({
  as: Surface = "div",
  emphasis,
  className = "",
  children,
  ...props
}: ComponentPropsWithoutRef<"section"> & {
  readonly as?: "div" | "section";
  readonly emphasis?: "feature";
}): JSX.Element {
  let corners = "frame-corners-panel";
  if (emphasis === "feature") {
    corners = "frame-corners-feature";
  }
  return (
    <Surface
      {...props}
      className={`in-[:is([data-surface],[data-page-workspace],li)]:flat-frame relative flush-panel:rounded-none rounded-(--frame-radius) flush-panel:border-0 bg-(--content-surface) flush-panel:bg-transparent flush-panel:p-0 p-5 flush-panel:shadow-none sm:flush-panel:p-0 sm:p-6 ${FRAME_CLASSES} ${corners} ${className}`}
      data-surface="panel"
      data-frame={emphasis}
    >
      <FrameCorners />
      {children}
    </Surface>
  );
}

export { Panel };
