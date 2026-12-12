import type { JSX, ReactNode } from "react";

// Setup and invalid links use a reading column. A running Timer fills the
// space below the header (the entire viewport in focus mode).
function TimerPageBody({
  running = false,
  focus = false,
  children,
}: {
  readonly running?: boolean;
  readonly focus?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let viewport: "page" | undefined;
  let layout = "mx-auto my-8 w-full max-w-timer-setup px-4 sm:my-10 sm:px-6";
  if (running === true) {
    viewport = "page";
    layout =
      "timer-viewport-container h-timer-page data-[timer-focus=true]:h-dvh";
  }
  return (
    <div
      className={`flex min-w-0 flex-col ${layout}`}
      data-timer-focus={focus}
      data-timer-viewport={viewport}
    >
      {children}
    </div>
  );
}

export { TimerPageBody };
