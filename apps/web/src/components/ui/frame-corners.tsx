import type { JSX } from "react";

// The appearance's four corner ornaments for a framed box: a page's box, a
// panel or a dialog. It goes first in the box, which positions it.
function FrameCorners(): JSX.Element {
  return (
    <span aria-hidden="true" className="frame-corners">
      <span className="frame-corner" data-corner="top-left" />
      <span className="frame-corner" data-corner="top-right" />
      <span className="frame-corner" data-corner="bottom-left" />
      <span className="frame-corner" data-corner="bottom-right" />
    </span>
  );
}

export { FrameCorners };
