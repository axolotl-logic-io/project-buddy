import { eq } from "drizzle-orm";
import type { Transaction } from "@/server/infrastructure/db/client.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import type { UserId } from "@/shared/domain/ids.ts";

// Keeps an existing account from being deleted until tx finishes. Returns
// false if the account is gone, so the caller can skip its dependent write.
async function lockAccountForWrite(
  tx: Transaction,
  id: UserId,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, id))
    .for("key share");
  return row !== undefined;
}

export { lockAccountForWrite };
