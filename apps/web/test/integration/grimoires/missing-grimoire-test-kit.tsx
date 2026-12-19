// Checks that a quest's page says the quest can't be found. The page
// renders that itself rather than calling notFound(); its page.tsx says why.

import { renderToStaticMarkup } from "react-dom/server";
import GrimoirePage from "@/app/grimoires/[grimoireId]/page.tsx";
import { PageNotFound } from "@/server/views/site/page-not-found.tsx";
import { userMessage } from "@/shared/contracts/app-error.ts";

// Opens the page of questId as the signed-in user, and reports whether it
// is the missing quest's page.
async function grimoireShowsNotFound(questId: string): Promise<boolean> {
  const page = await GrimoirePage({
    params: Promise.resolve({ grimoireId: questId }),
    searchParams: Promise.resolve({}),
  });
  const html = renderToStaticMarkup(page);
  const missing = renderToStaticMarkup(
    <PageNotFound message={userMessage("not-found")} />,
  );
  return html === missing;
}

export { grimoireShowsNotFound };
