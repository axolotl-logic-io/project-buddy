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
  let layout = "mx-auto my-8 w-full max-w-[49rem] px-4 sm:my-10 sm:px-6";
  if (running === true) {
    layout =
      "timer-page-viewport h-[calc(100dvh-var(--page-header-height))] data-[timer-focus=true]:h-dvh";
  }
  return (
    <div className={`flex min-w-0 flex-col ${layout}`} data-timer-focus={focus}>
      {children}
    </div>
  );
}

export { TimerPageBody };
