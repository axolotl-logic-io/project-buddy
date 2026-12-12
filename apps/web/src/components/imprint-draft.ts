import type { Cadence, LocalDate } from "@/streaks/streaks.ts";

interface ImprintDraft {
  readonly text: string;
  readonly cadence: Cadence | undefined;
  readonly day: LocalDate | undefined;
}

type Refuse = (message: string) => void;

export type { ImprintDraft, Refuse };
