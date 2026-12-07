import type { Metadata } from "next";
import type { JSX } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { BestiaryCard } from "@/components/bestiary-card.tsx";
import { EventTiles } from "@/components/experience/event-tiles.tsx";
import { ExperienceCard } from "@/components/experience/experience-card.tsx";
import { readActivityNow } from "@/health/health-store.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { NameForm } from "./name-form.tsx";

export const metadata: Metadata = { title: PROFILE_COPY.title };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

// The user's name, which rite replies and members see, on a card with their
// circle and experience, followed by their events and Bestiary.
export default async function ProfilePage(): Promise<JSX.Element> {
  const user = await requireUser();
  const { experience, bestiary } = await readActivityNow(user.id);
  return (
    <div className="workspace-content flex flex-col gap-6">
      <ExperienceCard experience={experience}>
        <NameForm name={user.name} />
      </ExperienceCard>
      <EventTiles experience={experience} />
      <BestiaryCard bestiary={bestiary} />
    </div>
  );
}
