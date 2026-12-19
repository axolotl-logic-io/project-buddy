import { savePassage } from "@/server/writes/passages/passage-store.ts";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import type {
  ParagraphResult,
  ParagraphView,
} from "@/shared/presentation/essays/paragraph.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

async function testEssay(
  ownerId: UserId,
  questId: GrimoireId,
  name: string,
): Promise<EssayAddress> {
  const essay = await savePassage(ownerId, questId, { type: "essay", name });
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
