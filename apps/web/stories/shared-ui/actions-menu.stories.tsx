import { fn } from "storybook/test";
import {
  ActionsMenu,
  MenuAction,
  MenuSeparator,
} from "@/client/shared/ui/actions-menu.tsx";
import preview from "../../.storybook/preview.tsx";

const edit = fn();
const remove = fn();

const meta = preview.meta({
  title: "Shared UI/Actions Menu",
  component: ActionsMenu,
  tags: ["autodocs"],
  args: {
    label: "Passage actions",
    heading: "Field notes",
    align: "start",
    children: (
      <>
        <MenuAction onSelect={edit}>Edit passage</MenuAction>
        <MenuSeparator />
        <MenuAction icon="trash" tone="danger" onSelect={remove}>
          Delete passage
        </MenuAction>
      </>
    ),
  },
});

export const PassageActions = meta.story({});
export const Disabled = meta.story({ args: { disabled: true } });
