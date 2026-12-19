import { Tabs } from "@base-ui/react/tabs";
import type { ComponentProps, JSX } from "react";
import { Tab, TabList } from "@/client/shared/ui/tabs.tsx";
import preview from "../../.storybook/preview.tsx";

const meta = preview.meta({
  title: "Shared UI/Tabs",
  component: TabList,
  tags: ["autodocs"],
  render(args: ComponentProps<typeof TabList>): JSX.Element {
    return (
      <Tabs.Root defaultValue="essay">
        <TabList {...args} aria-label="Grimoire panel">
          <Tab appearance={args.appearance} value="essay">
            Essay
          </Tab>
          <Tab appearance={args.appearance} value="notes">
            Notes
          </Tab>
          <Tab appearance={args.appearance} value="timer">
            Timer
          </Tab>
        </TabList>
        <Tabs.Panel value="essay">350 words</Tabs.Panel>
        <Tabs.Panel value="notes">No essay notes yet.</Tabs.Panel>
        <Tabs.Panel value="timer">Ready to start a writing sprint.</Tabs.Panel>
      </Tabs.Root>
    );
  },
});

export const Folder = meta.story({ args: { appearance: "folder" } });
export const Segmented = meta.story({ args: { appearance: "segmented" } });
