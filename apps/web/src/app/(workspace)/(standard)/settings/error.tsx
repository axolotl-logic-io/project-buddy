"use client";

import type { JSX } from "react";
import { PageError } from "@/components/ui/page-error.tsx";
import { WorkspaceContent } from "@/components/ui/page-workspace.tsx";
import { SignOutButtons } from "./sign-out-buttons.tsx";

export default function SettingsError({
  error,
  retry,
}: {
  readonly error: Error & { digest?: string };
  readonly retry: () => void;
}): JSX.Element {
  return (
    <WorkspaceContent>
      <PageError error={error} retry={retry} />
      <SignOutButtons />
    </WorkspaceContent>
  );
}
