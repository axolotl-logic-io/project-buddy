import type { JSX } from "react";
import { CornerOrnament } from "@/components/ui/ornament.tsx";

// The appearance's four corner ornaments for a framed box: a panel or a
// dialog. It goes first in the box, which positions it.
function FrameCorners(): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-frame-corner hidden supports-[mask:none]:block"
      data-frame-corners=""
    >
      <CornerOrnament corner="top-left" />
      <CornerOrnament corner="top-right" />
      <CornerOrnament corner="bottom-left" />
      <CornerOrnament corner="bottom-right" />
    </span>
  );
}

export { FrameCorners };
