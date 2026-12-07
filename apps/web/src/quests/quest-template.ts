import type { ComponentProps } from "react";
import { z } from "zod";
import type { Icon } from "@/components/ui/icon.tsx";
import {
  STARTING_DATES_NAME,
  STARTING_TASKS_NAME,
  type StartingList,
} from "@/lists/list.ts";
import { NEW_QUEST_COPY } from "@/ui/copy/quests.ts";

type QuestTemplateId = keyof typeof NEW_QUEST_COPY.templates;

interface QuestTemplate {
  readonly id: QuestTemplateId;
  readonly name: string;
  readonly summary: string;
  readonly icon: ComponentProps<typeof Icon>["name"];
  readonly lists: readonly StartingList[];
}

// The starting lists for callers that create a quest without a template.
const DEFAULT_QUEST_LISTS: readonly [StartingList, StartingList] = [
  { name: STARTING_TASKS_NAME, type: "task" },
  { name: "Ideas", type: "plain" },
];

const [tasks, ideas]: typeof DEFAULT_QUEST_LISTS = DEFAULT_QUEST_LISTS;

// Built-in templates, in the order New quest offers them.
const QUEST_TEMPLATES: readonly [QuestTemplate, ...QuestTemplate[]] = [
  {
    id: "starter",
    ...NEW_QUEST_COPY.templates.starter,
    icon: "list-task",
    lists: [
      {
        ...tasks,
        items: [
          { text: "Add a task" },
          { text: "Add an idea" },
          { text: "Add a date" },
        ],
      },
      ideas,
      { name: STARTING_DATES_NAME, type: "date" },
    ],
  },
  {
    id: "blank",
    ...NEW_QUEST_COPY.templates.blank,
    icon: "blank-page",
    lists: [],
  },
];

const QUEST_TEMPLATE_ID = z.enum(QUEST_TEMPLATES.map(({ id }) => id));

const DEFAULT_QUEST_TEMPLATE: QuestTemplate = QUEST_TEMPLATES[0];

export type { QuestTemplateId };
export {
  DEFAULT_QUEST_LISTS,
  DEFAULT_QUEST_TEMPLATE,
  QUEST_TEMPLATE_ID,
  QUEST_TEMPLATES,
};
