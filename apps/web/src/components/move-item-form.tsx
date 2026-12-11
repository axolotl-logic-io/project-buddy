"use client";

import { Dialog } from "radix-ui";
import {
  type ComponentProps,
  type JSX,
  type SubmitEvent,
  useCallback,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { Button } from "@/components/ui/button.tsx";
import { SelectField } from "@/components/ui/field.tsx";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveList, MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";

function taskHint(
  item: ListItem,
  destination: MoveList,
  current: QuestId,
): string {
  const { list, quest } = destination;
  if (list.type !== "task") {
    if (item.taskNumber !== null) {
      return LISTS_COPY.leavesTasks(
        list.name,
        item.recurring || item.checkedOff,
      );
    }
    return "";
  }
  if (item.taskNumber === null) {
    return LISTS_COPY.becomesTask(quest.name, quest.nextTaskNumber);
  }
  if (quest.id === current) {
    return LISTS_COPY.sameTaskNumber(quest.name, item.taskNumber);
  }
  return LISTS_COPY.newTaskNumber(quest.name, quest.nextTaskNumber);
}

function MoveForm({
  quests,
  source,
  item,
  busy,
  problem,
  onMove,
}: {
  readonly quests: readonly MoveQuest[];
  readonly source: { readonly questId: QuestId; readonly list: List };
  readonly item: ListItem;
  readonly busy: boolean;
  readonly problem: string | undefined;
  readonly onMove: (destination: MoveList) => Promise<void>;
}): JSX.Element {
  const [questId, setQuestId] = useState<string>(source.questId);
  const [listId, setListId] = useState<string>("");
  const quest = quests.find(({ id }) => id === questId);
  const lists = quest?.lists.filter(({ id }) => id !== source.list.id) ?? [];
  const selected = lists.find(({ id }) => id === listId) ?? lists[0];
  let destination: MoveList | undefined;
  let hint = "";
  if (quest?.active === true && selected !== undefined) {
    destination = { quest, list: selected };
    hint = taskHint(item, destination, source.questId);
  }
  let listOptions: ComponentProps<typeof SelectField>["options"] = [
    { value: "", label: LISTS_COPY.noMoveLists },
  ];
  if (destination !== undefined) {
    listOptions = lists.map(({ id, name, type }) => ({
      value: id,
      label: name,
      description: LISTS_COPY.types[type],
    }));
  }
  const onQuest = useCallback((value: string): void => {
    setQuestId(value);
    setListId("");
  }, []);
  const onList = useCallback((value: string): void => {
    setListId(value);
  }, []);
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const chosenQuest = quests.find(({ id }) => id === form.get("quest"));
      const chosenList = chosenQuest?.lists.find(
        ({ id }) => id === form.get("list"),
      );
      if (
        !busy &&
        chosenQuest?.active === true &&
        chosenList !== undefined &&
        chosenList.id !== source.list.id
      ) {
        reportAsyncEventFailure(
          onMove({ quest: chosenQuest, list: chosenList }),
        );
      }
    },
    [busy, quests, source.list.id, onMove],
  );
  const copy = LISTS_COPY.move(source.list.type);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Dialog.Title asChild={true}>
          <Heading>{copy.title}</Heading>
        </Dialog.Title>
        <Dialog.Close asChild={true}>
          <Button
            aria-label={LISTS_COPY.close}
            className="min-w-(--target-size)"
            variant="secondary"
            disabled={busy}
          >
            <Icon name="close" />
          </Button>
        </Dialog.Close>
      </div>
      <Dialog.Description className="text-muted">
        {copy.description}
      </Dialog.Description>
      <figure className="split-original">
        <figcaption className="split-label">{copy.original}</figcaption>
        <blockquote className="split-original-text">{item.text}</blockquote>
      </figure>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <SelectField
          label={LISTS_COPY.fields.quest}
          name="quest"
          value={questId}
          onValueChange={onQuest}
          disabled={busy}
          options={quests.map((each) => {
            let { name } = each;
            if (each.id === source.questId) {
              name = LISTS_COPY.thisQuest(name);
            }
            return {
              value: each.id,
              label: QUEST_SHARING_COPY.option(name, each.sharing),
              disabled: !each.active,
            };
          })}
        />
        <SelectField
          label={LISTS_COPY.fields.list}
          name="list"
          value={selected?.id ?? ""}
          onValueChange={onList}
          disabled={busy || destination === undefined}
          options={listOptions}
        />
        {hint !== "" && <FieldHint aria-live="polite">{hint}</FieldHint>}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
          <Dialog.Close asChild={true}>
            <Button variant="secondary" disabled={busy}>
              {LISTS_COPY.cancel}
            </Button>
          </Dialog.Close>
          <Button type="submit" disabled={busy || destination === undefined}>
            <Icon name="move-item" />
            {copy.title}
          </Button>
        </div>
      </form>
    </>
  );
}

export { MoveForm };
