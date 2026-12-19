import type { ComponentProps, JSX } from "react";
import { fn } from "storybook/test";
import { SearchField } from "@/client/shared/ui/search-field.tsx";
import preview from "../../.storybook/preview.tsx";

import { SearchFieldExample } from "./search-field-example.tsx";

const meta = preview.meta({
  title: "Shared UI/Search Field",
  component: SearchField,
  tags: ["autodocs"],
  args: { label: "Search passages", value: "", onValueChange: fn() },
  render(args: ComponentProps<typeof SearchField>): JSX.Element {
    return <SearchFieldExample key={args.value} {...args} />;
  },
});

export const Empty = meta.story({});
export const WithQuery = meta.story({ args: { value: "field notes" } });
export const Library = meta.story({
  args: { frame: "library", label: "Search Library", shortcut: "/" },
});
