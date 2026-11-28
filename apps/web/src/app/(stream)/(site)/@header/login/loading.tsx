import type { JSX } from "react";
import { CompletePageRefresh } from "@/app/(stream)/complete-page-refresh.tsx";
import { PageHeader } from "@/components/page-header.tsx";

// Sign-in content is ready independently of the session's site panel.
export default function SignInHeaderLoading(): JSX.Element {
  return (
    <>
      <PageHeader loading={true} panel={null} />
      <CompletePageRefresh />
    </>
  );
}
