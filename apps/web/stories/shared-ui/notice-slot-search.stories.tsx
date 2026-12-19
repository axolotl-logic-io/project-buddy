/** @module-tag discoverability */
/** @module-tag discoverability */
import { type JSX, useCallback, useState } from "react";
import { Button } from "@/client/shared/ui/button.tsx";
import { NoticeSlot } from "@/client/shared/ui/notice-slot.tsx";
import preview from "../../.storybook/preview.tsx";
import { checkNarrowingResults } from "../../test/storybook/shared-ui/notice-slot-search.play.ts";

function SearchExample(): JSX.Element {
  const [query, setQuery] = useState("");
  const narrowResults = useCallback((): void => {
    setQuery("river");
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <Button className="self-start" onClick={narrowResults}>
        Show matching spells
      </Button>
      <NoticeSlot fresh={query}>
        <p>Read about rivers</p>
        {query === "" && <p>Read about mountains</p>}
      </NoticeSlot>
      <p>End of results</p>
    </div>
  );
}

const meta = preview.meta({
  title: "Shared UI/Notice Slot Search",
  component: NoticeSlot,
});

export const NarrowingResults = meta.story({
  render: SearchExample,
  play: checkNarrowingResults,
});
