// Moving one row of an ordered set, such as a list's items or a Zotero
// Collection list's references, to a new place among the others.
import { type AnyColumn, type SQL, sql } from "drizzle-orm";

// The position each of ids takes once id moves to just before the id
// before, or to the end when before is undefined, as an SQL expression of
// idColumn that gives each row its new position from 0: "missing" when id
// or before isn't among ids, and "unchanged" when the move leaves the order
// as it is. ids are in their current order.
function moveBefore(
  idColumn: AnyColumn,
  ids: readonly string[],
  id: string,
  before: string | undefined,
): SQL | "missing" | "unchanged" {
  const from = ids.indexOf(id);
  if (from < 0) {
    return "missing";
  }
  const rest = ids.filter((other) => other !== id);
  let to = rest.length;
  if (before !== undefined) {
    to = rest.indexOf(before);
    if (to < 0) {
      return "missing";
    }
  }
  if (to === from) {
    return "unchanged";
  }
  rest.splice(to, 0, id);
  const positions = sql.join(
    rest.map(
      (each, position) => sql`when ${each}::uuid then ${position}::integer`,
    ),
    sql` `,
  );
  return sql`case ${idColumn} ${positions} end`;
}

export { moveBefore };
