import type { JSX, ReactNode } from "react";

interface FrameProps {
  readonly children: ReactNode;
}

// Route layouts reserve geometry before their segment's data arrives. They
// also surround empty and error content; no user data belongs in a frame.
function PageFrame({ children }: FrameProps): JSX.Element {
  return <div className="page-column">{children}</div>;
}

function EditorFrame({ children }: FrameProps): JSX.Element {
  return <div className="page-column page-frame-editor">{children}</div>;
}

// The quest frame leaves room for the Timer panel on wide screens.
function QuestFrame({ children }: FrameProps): JSX.Element {
  return <div className="page-column page-frame-quest">{children}</div>;
}

// The Timer's shared frame. Its page CSS lets a running timer use the full
// width while keeping setup contained.
function TimerFrame({ children }: FrameProps): JSX.Element {
  return <div className="page-column page-frame-timer">{children}</div>;
}

export { EditorFrame, PageFrame, QuestFrame, TimerFrame };
