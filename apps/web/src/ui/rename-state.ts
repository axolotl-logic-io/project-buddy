import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";

// What the trail's rename pencil (src/components/trail-rename.tsx) renames:
// a quest, or one of a quest's lists, by its current name.
type RenameSubject =
  | { readonly kind: "quest"; readonly id: QuestId; readonly name: string }
  | {
      readonly kind: "list";
      readonly questId: QuestId;
      readonly id: ListId;
      readonly name: string;
    };

// What a rename action answers the pencil: nothing yet, the saved name, or
// why the name was refused.
type RenameState =
  | { readonly kind: "idle" }
  | { readonly kind: "saved"; readonly name: string }
  | { readonly kind: "invalid"; readonly message: string };

export type { RenameState, RenameSubject };
