// Checks that a quest's page says the quest can't be found. The page
// renders that itself rather than calling notFound(); its page.tsx says why.

import { renderToStaticMarkup } from "react-dom/server";
import { QuestNotFound } from "@/app/(workspace)/quests/[questId]/(overview)/quest-not-found.tsx";
import { QuestContent } from "@/app/(workspace)/quests/[questId]/(overview)/quest-page.tsx";

// Opens the page of questId as the signed-in user, and reports whether it
// is the missing quest's page.
async function questShowsNotFound(questId: string): Promise<boolean> {
  const page = await QuestContent({
    params: Promise.resolve({ questId }),
    searchParams: Promise.resolve({}),
  });
  const html = renderToStaticMarkup(page);
  const missing = renderToStaticMarkup(<QuestNotFound />);
  return html === missing;
}

export { questShowsNotFound };
