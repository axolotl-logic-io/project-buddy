import type { JSX } from "react";
import { z } from "zod";
import { HeaderLinksAt } from "@/components/header-links.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { userMessage } from "@/errors/app-error.ts";
import { SUBMISSION_PROBLEM } from "@/routes.ts";

const SINGLE_VALUE = z.string();

// The header and any submission notice follow the destination's page and query.
async function DestinationHeader({
  path,
  searchParams,
}: {
  readonly path: readonly string[];
  readonly searchParams: PageProps<"/">["searchParams"];
}): Promise<JSX.Element> {
  const {
    quest,
    section,
    [SUBMISSION_PROBLEM]: submission,
  } = await searchParams;

  return (
    <>
      <HeaderLinksAt
        path={path}
        quest={SINGLE_VALUE.safeParse(quest).data}
        section={SINGLE_VALUE.safeParse(section).data}
      />
      {submission === "updating" && <Alert>{userMessage("updating")}</Alert>}
    </>
  );
}

export { DestinationHeader };
