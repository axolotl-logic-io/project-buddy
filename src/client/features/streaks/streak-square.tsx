"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps, JSX } from "react";
import { Button } from "@/client/base/button.tsx";
import { CheckSquare } from "@/client/base/check-square.tsx";
import { Icon } from "@/client/base/icon.tsx";
import { periodName } from "@/client/features/streaks/period-name.ts";
import type {
  Cadence,
  DayMark,
  MarkChange,
} from "@/domain/features/streaks/streaks.ts";
import type { GrimoireId } from "@/domain/shared/ids.ts";
import type { LocalDate } from "@/domain/shared/local-date.ts";

const CHECKABLE: ReadonlySet<DayMark> = new Set([
  "done",
  "missed",
  "pending",
  "unadded",
]);
const STREAK_MARK_STYLE: Record<
  DayMark,
  ComponentProps<typeof CheckSquare>["mark"]
> = {
  done: "checked",
  missed: "unchecked",
  pending: "pending",
  unadded: "unadded",
  untracked: "untracked",
};

function StreakSquare({
  grimoireId,
  number,
  text,
  cadence,
  date,
  mark,
  current,
  onMark,
}: {
  readonly grimoireId: GrimoireId;
  readonly number: number;
  readonly text: string;
  readonly cadence: Cadence;
  readonly date: LocalDate;
  readonly mark: DayMark;
  readonly current: boolean;
  readonly onMark: (
    change: MarkChange & { readonly grimoireId: GrimoireId },
  ) => void;
}): JSX.Element {
  const t = useTranslations();
  const isDone = mark === "done";
  function toggle(): void {
    onMark({ grimoireId, number, date, done: !isDone });
  }
  const period = periodName(t, cadence, date);
  let square = (
    <CheckSquare mark={STREAK_MARK_STYLE[mark]}>
      <span className="sr-only">{t(`home.period.${mark}`, { period })}</span>
    </CheckSquare>
  );
  if (CHECKABLE.has(mark)) {
    const name = mark === "unadded" ? "home.unaddedSquare" : "home.square";
    square = (
      <Button
        aria-label={t(name, { task: text, period })}
        variant="cell"
        pressed={isDone}
        onClick={toggle}
      >
        <CheckSquare mark={STREAK_MARK_STYLE[mark]}>
          {isDone && <Icon name="check" />}
        </CheckSquare>
      </Button>
    );
  }
  return (
    <td
      className="group/task grid place-items-center self-stretch data-[current=true]:bg-period-current @max-streak-table:row-start-2"
      data-current={current}
    >
      {square}
    </td>
  );
}

export { StreakSquare };
