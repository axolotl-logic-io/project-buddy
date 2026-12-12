"use server";

import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { QUEST_ID } from "@/ids.ts";
import { checkQuickAddText, type QuickAddQuest } from "@/lists/quick-add.ts";
import { listQuests } from "@/quests/store.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { readQuestToday } from "./date-store.ts";
import { ITEM_LIST_TYPE, LIST_ID } from "./list.ts";
import { LIST_ITEM_DAY } from "./list-item.ts";
import { writeListContents } from "./list-item-store.ts";
import { readLists } from "./list-store.ts";

type QuickAddResult =
  | { readonly kind: "saved" }
  | {
      readonly kind: "problem";
      readonly text:
        | typeof QUICK_ADD_COPY.chooseList
        | typeof QUICK_ADD_COPY.listUnavailable
        | typeof QUICK_ADD_COPY.tooLongForList
        | ReturnType<typeof QUICK_ADD_COPY.problem>;
    };

const REQUEST = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  text: z.string(),
  day: LIST_ITEM_DAY.optional(),
  checkedOff: z.boolean().optional(),
});

async function listQuickAddQuests(): Promise<QuickAddQuest[]> {
  const user = await requireUser();
  const quests = await listQuests(user.id);
  const offered = await Promise.all(
    quests
      .filter(({ status }) => status === "active")
      .map(async ({ id, name, sharing }) => {
        const [lists, today] = await Promise.all([
          readLists(user.id, id),
          readQuestToday(user.id, id),
        ]);
        if (today === undefined) {
          return [];
        }
        return [
          {
            id,
            name,
            sharing,
            today,
            // Only item lists can take Quick Add entries.
            lists: lists.flatMap(({ id: listId, name: listName, type }) => {
              const itemType = ITEM_LIST_TYPE.safeParse(type).data;
              if (itemType === undefined) {
                return [];
              }
              return [{ id: listId, name: listName, type: itemType }];
            }),
          },
        ];
      }),
  );
  return offered.flat();
}

async function saveQuickAdd(request: unknown): Promise<QuickAddResult> {
  const user = await requireUser();
  const input = REQUEST.safeParse(request).data;
  if (input === undefined) {
    return { kind: "problem", text: QUICK_ADD_COPY.chooseList };
  }
  const checked = checkQuickAddText(input.text);
  if ("problem" in checked) {
    return { kind: "problem", text: QUICK_ADD_COPY.problem(checked.problem) };
  }
  const { questId, listId } = input;
  const { result } = await writeListContents(user.id, questId, listId, {
    kind: "quick-add",
    checkedOff: input.checkedOff,
    text: checked.text,
    day: input.day,
  });
  if (result === "invalid-text") {
    return { kind: "problem", text: QUICK_ADD_COPY.tooLongForList };
  }
  if (result !== "saved") {
    return { kind: "problem", text: QUICK_ADD_COPY.listUnavailable };
  }
  return { kind: "saved" };
}

export { listQuickAddQuests, saveQuickAdd };
