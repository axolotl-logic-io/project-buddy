"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/auth/current-user.ts";
import { QUEST_ID } from "@/ids.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import {
  changeOutline,
  type OutlineResult,
  removeEssay,
  saveParagraph,
} from "./essay-store.ts";
import { OUTLINE_CHANGE } from "./outline.ts";
import { PARAGRAPH_WRITE, type ParagraphResult } from "./paragraph.ts";

const ADDRESS = z.object({ questId: QUEST_ID, essayId: LIST_ID });
const REQUEST = ADDRESS.extend({ change: OUTLINE_CHANGE });

async function changeOutlineAction(
  request: unknown,
): Promise<OutlineResult | { readonly kind: "invalid" }> {
  const user = await requireUser();
  const input = REQUEST.safeParse(request).data;
  if (input === undefined) {
    return { kind: "invalid" };
  }
  return changeOutline(user.id, input, input.change);
}

async function removeEssayAction(request: unknown): Promise<string> {
  const user = await requireUser();
  const address = ADDRESS.safeParse(request).data;
  if (address === undefined || !(await removeEssay(user.id, address))) {
    return ESSAY_COPY.unavailable;
  }
  redirect(`/quests/${address.questId}`);
}

async function saveParagraphAction(request: unknown): Promise<ParagraphResult> {
  const receivedAt = new Date();
  const user = await requireUser();
  const input = ADDRESS.extend({ change: PARAGRAPH_WRITE }).safeParse(
    request,
  ).data;
  if (input === undefined) {
    return { kind: "invalid" };
  }
  return saveParagraph(user.id, input, input.change, receivedAt);
}

export { changeOutlineAction, removeEssayAction, saveParagraphAction };
