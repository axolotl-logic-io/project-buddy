import { SearchHighlight } from "@/shared/presentation/ui/search-highlight.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/SearchHighlight",
  component: SearchHighlight,
  tags: ["autodocs"],
  args: { text: "Field notes on coastal birds", query: "coastal" },
});

export const Match = meta.story({ args: {} });

export const NoMatch = meta.story({ args: { query: "forest" } });
