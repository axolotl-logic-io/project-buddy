import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { QuestContent } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-page.tsx";
import { listPerformances } from "@/performances/performance-store.ts";
import { PERFORMANCE_COPY } from "@/ui/copy/performances.ts";
import { expectQuestNotFound } from "../../../../quests/missing-quest-test-kit.tsx";
import { twoUsers } from "../../../../test-database/two-users-test-kit.ts";

// The page renders here outside Next's App Router, which New list's dialog
// navigates with; notFound and the rest stay Next's own.
vi.mock(import("next/navigation"), async (importOriginal) => {
  const { useRouter } = await import(
    "../../../../components/router-test-kit.ts"
  );
  return { ...(await importOriginal()), useRouter };
});

// The quest's page, as the signed-in user sees it.
async function pageHtml(questId: string): Promise<string> {
  return renderToStaticMarkup(
    await QuestContent({
      params: Promise.resolve({ questId }),
      searchParams: Promise.resolve({}),
    }),
  );
}

describe("quest without a performance", () => {
  test("a quest without a performance still shows its workspace", async () => {
    const { her, herData } = await twoUsers();
    const quest = await herData.quest("Own fox");

    const html = await pageHtml(quest.id);

    expect(html).toContain(quest.name);
    expect(html).not.toContain(PERFORMANCE_COPY.message);
    await expect(listPerformances(her.id, quest.id)).resolves.toStrictEqual([]);
  });
});

describe("use_case_open_quest", () => {
  test("another user's quest is not found, and starts nothing", async () => {
    const { her, other, otherData } = await twoUsers();
    const foreign = await otherData.quest("Private den");

    await expectQuestNotFound(foreign.id);

    await expect(listPerformances(her.id, foreign.id)).resolves.toStrictEqual(
      [],
    );
    await expect(listPerformances(other.id, foreign.id)).resolves.toStrictEqual(
      [],
    );
  });
});
