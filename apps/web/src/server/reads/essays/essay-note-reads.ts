import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { keepGrimoireRead } from "@/server/infrastructure/db/grimoire-read-cache.ts";
import { essayNotes } from "@/server/infrastructure/db/tables/essays.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { essayScope } from "@/server/reads/essays/essay-reads.ts";
import type { EssayAddress } from "@/shared/contracts/essays/essay-address.ts";
import type { EssayNote } from "@/shared/contracts/essays/essay-note.ts";
import type { UserId } from "@/shared/domain/ids.ts";

// The essay's notes, newest first, or none when the essay isn't open to user.
async function readEssayNotes(
  user: UserId,
  address: EssayAddress,
): Promise<EssayNote[]> {
  "use cache";
  keepGrimoireRead(user, address.questId);
  return await withAppErrors("readEssayNotes", () =>
    getDb()
      .select({
        id: essayNotes.id,
        text: essayNotes.text,
        createdAt: essayNotes.createdAt,
      })
      .from(essayNotes)
      .innerJoin(passages, eq(passages.id, essayNotes.essayId))
      .where(essayScope(user, address))
      .orderBy(desc(essayNotes.createdAt), desc(essayNotes.id)),
  );
}

export { readEssayNotes };
