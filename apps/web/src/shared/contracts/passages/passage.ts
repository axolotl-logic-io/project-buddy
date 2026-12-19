// A quest's list as the pages, views and stores share it. The browser imports
// this module, so it imports nothing server-only.

import type {
  PassageId,
  PassageKind,
} from "@/shared/domain/passages/passage.ts";

// One of a quest's lists.
interface Passage {
  readonly id: PassageId;
  readonly name: string;
  readonly type: PassageKind;
  readonly position: number;
  readonly version: number;
}

interface PassageNameConflict {
  readonly kind: "name-taken";
  readonly grimoireName: string;
  readonly passageName: string;
}

export type { Passage, PassageNameConflict };
