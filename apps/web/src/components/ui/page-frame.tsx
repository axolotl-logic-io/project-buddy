import type { JSX, ReactNode } from "react";

const FRAME_WIDTH = {
  reading: "max-w-(--page-column-width) px-4 sm:px-(--page-column-wide-gutter)",
  full: "px-4 sm:px-(--page-column-wide-gutter)",
  compact: "px-2 sm:px-3",
  flush: "",
};

const PAGE_INSETS =
  "pt-6 pb-8 sm:pt-8 sm:pb-10 [.page-header+main_&]:pt-4 sm:[.page-header+main_&]:pt-6 has-[:is(.ledger,.performance-thread)]:pb-0";

// Route layouts reserve geometry before their segment's data arrives. They
// also surround empty and error content; no user data belongs in a frame.
function PageFrame({
  layout = "reading",
  className = "",
  children,
}: {
  readonly layout?: keyof typeof FRAME_WIDTH;
  readonly className?: string;
  readonly children: ReactNode;
}): JSX.Element {
  let insets = PAGE_INSETS;
  if (layout === "flush") {
    insets = "";
  }
  return (
    <div
      data-page-frame=""
      className={`mx-auto flex w-full flex-1 flex-col gap-8 ${FRAME_WIDTH[layout]} ${insets} ${className}`}
    >
      {children}
    </div>
  );
}

export { PageFrame };
