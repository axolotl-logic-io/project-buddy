import type { Metadata } from "next";
import type { JSX } from "react";
import { currentUser } from "@/auth/current-user.ts";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { StreamUrlGenerator } from "@/components/timer/stream-url-generator.tsx";
import { TimerSetup } from "@/components/timer/timer-setup.tsx";
import { TIMER_COPY } from "@/ui/copy/timer.ts";

export const metadata: Metadata = { title: TIMER_COPY.title };

// The Timer's setup, a destination of its own, apart from every quest,
// which anyone may open, signed in or not.
export default async function TimerSetupPage(): Promise<JSX.Element> {
  const user = await currentUser();
  return (
    <PageWorkspace intro={TIMER_COPY.intro}>
      <div className="workspace-content flex flex-col gap-8">
        <TimerSetup account={user?.id} />
        <StreamUrlGenerator />
      </div>
    </PageWorkspace>
  );
}
