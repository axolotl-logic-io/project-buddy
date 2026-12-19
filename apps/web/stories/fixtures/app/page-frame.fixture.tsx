import type { JSX } from "react";

import { PageFrame } from "@/shared/presentation/page-frame.tsx";

function inPageFrame(content: JSX.Element, underHeader = false): JSX.Element {
  return (
    <main className="flex flex-1 flex-col">
      <PageFrame underHeader={underHeader}>{content}</PageFrame>
    </main>
  );
}

export { inPageFrame };
