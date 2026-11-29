"use client";

import type { ComponentProps, JSX } from "react";
import ProfileError from "@/app/(stream)/(site)/(workspace)/profile/error.tsx";

export default function CompleteProfileError(
  props: ComponentProps<typeof ProfileError>,
): JSX.Element {
  return <ProfileError {...props} />;
}
