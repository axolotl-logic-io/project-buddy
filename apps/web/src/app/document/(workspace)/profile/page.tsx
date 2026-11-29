import type { Metadata } from "next";
import type { JSX } from "react";
import ProfilePage from "@/app/(stream)/(site)/(workspace)/profile/page.tsx";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";

export const metadata: Metadata = { title: PROFILE_COPY.title };
export const instant = true;

export default function CompleteProfilePage(): JSX.Element {
  return <ProfilePage />;
}
