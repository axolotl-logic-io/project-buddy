import type { EssayAddress } from "@/essays/essay-store.ts";
import type { ParagraphResult, ParagraphView } from "@/essays/paragraph.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { saveList } from "@/lists/list-store.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function testEssay(
  ownerId: UserId,
  questId: QuestId,
  name: string,
): Promise<EssayAddress> {
  const essay = await saveList(ownerId, questId, { type: "essay", name });
  requireTestCondition(
    typeof essay === "object" && "id" in essay,
    "Essay not created",
  );
  return { questId, essayId: essay.id };
}

function savedParagraph(result: ParagraphResult): ParagraphView {
  requireTestCondition(
    result.kind === "saved" && result.current !== undefined,
    `Paragraph save returned ${result.kind}`,
  );
  return result.current;
}

export { savedParagraph, testEssay };
