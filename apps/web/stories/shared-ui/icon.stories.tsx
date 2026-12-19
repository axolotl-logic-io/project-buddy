import { Icon } from "@/shared/presentation/ui/icon.tsx";
import preview from "../../.storybook/preview.tsx";

import { iconFixture } from "../fixtures/components/ui/icon.fixture.tsx";

const meta = preview.meta({
  title: "Shared UI/Icon",
  component: Icon,
  tags: ["autodocs"],
  args: { name: "search" },
});

export const Search = meta.story({ args: {} });

export const Pin = meta.story({ args: { name: "pin" } });

export const Check = meta.story({ args: { name: "check" } });

export const WithButtons = meta.story({ render: iconFixture });
