import Link from "next/link";
import type { JSX } from "react";
import { longWeekdayOf } from "@/components/calendar-days.ts";
import { Button } from "@/components/ui/button.tsx";
import type { EssayAddress } from "@/essays/essay-store.ts";
import { type EssayToolsView, signedWords } from "@/essays/essay-words.ts";
import { essayExportPath } from "@/essays/paragraph.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";

function EssayTools({
  address,
  view,
}: {
  readonly address: EssayAddress;
  readonly view: EssayToolsView;
}): JSX.Element {
  const { count, days, today, wordsToExperience } = view;
  return (
    <div className="essay-tools">
      <p className="essay-tools-count">
        {ESSAY_COPY.wordCount(count)} <span>{ESSAY_COPY.wordUnit(count)}</span>
      </p>
      <p className="essay-tools-progress">
        {ESSAY_COPY.writingProgress(
          signedWords(days.at(-1)?.total ?? 0),
          wordsToExperience,
        )}
      </p>
      <table aria-label={ESSAY_COPY.dayTotals}>
        <tbody>
          {days.toReversed().map(({ date, total }) => {
            let label = longWeekdayOf(date);
            if (date === today) {
              label = ESSAY_COPY.today;
            }
            return (
              <tr key={date} data-current={date === today}>
                <th scope="row">
                  <time dateTime={date}>{label}</time>
                </th>
                <td>{signedWords(total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Button asChild={true} variant="secondary">
        <Link href={essayExportPath(address)}>{ESSAY_COPY.export}</Link>
      </Button>
    </div>
  );
}

export { EssayTools };
