"use client";

import { useRouter } from "next/navigation";
import {
  type JSX,
  type SubmitEvent,
  useCallback,
  useId,
  useState,
} from "react";
import { saveActivityAction } from "@/actions/activities/activity-actions.ts";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import { TextField } from "@/client/shared/ui/field.tsx";
import {
  type Activity,
  type ActivityChoice,
  MAX_ACTIVITY_NAME_LENGTH,
} from "@/shared/contracts/activities.ts";
import { ACTIVITIES_COPY as COPY } from "@/shared/presentation/copy/activities.ts";
import { formatQuantity } from "@/shared/presentation/copy/count.ts";
import { Card } from "@/shared/presentation/ui/card.tsx";
import { Alert } from "@/shared/presentation/ui/form-message.tsx";
import { Heading, TextLink } from "@/shared/presentation/ui/typography.tsx";

function ActivityEditor({
  today,
  activity,
  choices,
  nextColor,
}: {
  readonly today: string;
  readonly activity: Activity | undefined;
  readonly choices: readonly ActivityChoice[];
  readonly nextColor: 0 | 1 | 2;
}): JSX.Element {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const detailsId = useId();
  const linkedWorkId = useId();
  const days = new Set(
    activity?.days ?? [new Date(`${today}T12:00:00Z`).getUTCDay()],
  );
  const passageIds = new Set(activity?.passageIds);
  const taskIds = new Set(activity?.taskIds);
  const color = activity?.color ?? nextColor;
  const activityId = activity?.id;
  const tasks = choices.flatMap((choice) =>
    choice.tasks.map((task) => ({
      ...task,
      grimoire: choice.grimoire,
      passage: choice.name,
    })),
  );
  const save = useCallback(
    async (data: FormData): Promise<void> => {
      setProblem("");
      setPending(true);
      try {
        const result = await saveActivityAction({
          id: activityId,
          name: data.get("name"),
          start: data.get("start"),
          end: data.get("end"),
          days: data.getAll("days").map(Number),
          passageIds: data.getAll("passages"),
          taskIds: data.getAll("tasks"),
        });
        if (result.kind === "saved") {
          router.push("/activities");
        } else {
          setProblem(result.text);
        }
      } catch {
        setProblem(COPY.saveProblem);
      } finally {
        setPending(false);
      }
    },
    [activityId, router],
  );
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      reportAsyncEventFailure(save(new FormData(event.currentTarget)));
    },
    [save],
  );
  let saveLabel: string = COPY.save;
  if (pending === true) {
    saveLabel = COPY.saving;
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-5">
        <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
          <Card
            aria-labelledby={detailsId}
            className="flex min-w-0 flex-col gap-4 p-4 sm:p-5"
          >
            <Heading id={detailsId}>{COPY.schedule}</Heading>
            <TextField
              label={COPY.name}
              autoComplete="off"
              maxLength={MAX_ACTIVITY_NAME_LENGTH}
              name="name"
              required={true}
              defaultValue={activity?.name}
              className="min-h-target min-w-0"
            />
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <TextField
                label={COPY.start}
                type="date"
                name="start"
                required={true}
                defaultValue={activity?.start ?? today}
                className="min-h-target min-w-0"
              />
              <TextField
                label={COPY.end}
                type="date"
                name="end"
                required={true}
                defaultValue={activity?.end ?? today}
                className="min-h-target min-w-0"
              />
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="font-semibold text-sm">{COPY.days}</legend>
              <div className="flex flex-wrap gap-1">
                {COPY.weekdays.map(([day, short], index) => (
                  <label
                    key={day}
                    className="relative flex min-h-target min-w-target cursor-pointer items-center justify-center rounded-control border border-line px-1.5 text-xs has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
                  >
                    <input
                      aria-label={day}
                      defaultChecked={days.has(index)}
                      className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
                      name="days"
                      value={index}
                      type="checkbox"
                    />
                    <span aria-hidden="true">{short}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div
              className="overflow-hidden rounded-control border border-line/50"
              data-activity-palette={color}
            >
              <div className="flex items-center gap-2 bg-card-paper p-3 text-muted text-sm">
                <span
                  className="size-3 rounded-full bg-(--activity-fill)"
                  aria-hidden="true"
                />
                {`${COPY.colors[color]}${COPY.separator}${COPY.assignedColor}`}
              </div>
              <div className="text-(color:--activity-ink) bg-(--activity-fill) px-4 py-2 font-heading">
                {COPY.headerPreview}
              </div>
            </div>
          </Card>
          <Card
            aria-labelledby={linkedWorkId}
            className="flex min-w-0 flex-col gap-4 p-4 sm:p-5"
          >
            <Heading id={linkedWorkId}>{COPY.linkedWork}</Heading>
            <p className="text-muted text-sm">{COPY.linkIntro}</p>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-semibold text-sm">
                {COPY.wholePassages}
              </legend>
              {choices.length === 0 && (
                <p className="text-muted text-sm">{COPY.noActivePassages}</p>
              )}
              {choices.length > 0 && (
                <div className="flex flex-col divide-y divide-line/50 rounded-control border border-line/50 bg-field">
                  {choices.map((choice) => (
                    <label
                      key={choice.id}
                      className="flex min-h-target cursor-pointer items-center gap-3 px-2 py-1.5"
                    >
                      <input
                        defaultChecked={passageIds.has(choice.id)}
                        name="passages"
                        value={choice.id}
                        type="checkbox"
                        className="size-6 shrink-0 accent-primary"
                      />
                      <span className="wrap-anywhere min-w-0">
                        <strong className="block">{choice.name}</strong>
                        <small className="text-muted">
                          {`${choice.grimoire}${COPY.separator}${formatQuantity(choice.tasks.length, "task", "tasks")}`}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-semibold text-sm">
                {COPY.individualTasks}
              </legend>
              {tasks.length === 0 && (
                <p className="text-muted text-sm">{COPY.noActiveTasks}</p>
              )}
              {tasks.length > 0 && (
                <div className="flex max-h-72 flex-col divide-y divide-line/50 overflow-y-auto rounded-control border border-line/50 bg-field">
                  {tasks.map((task) => (
                    <label
                      key={task.id}
                      className="flex min-h-target cursor-pointer items-center gap-3 px-2 py-1.5"
                    >
                      <input
                        defaultChecked={taskIds.has(task.id)}
                        name="tasks"
                        value={task.id}
                        type="checkbox"
                        className="size-6 shrink-0 accent-primary"
                      />
                      <span className="wrap-anywhere min-w-0">
                        <strong className="block">{task.text}</strong>
                        <small className="text-muted">
                          {COPY.source(task.grimoire, task.passage)}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          </Card>
        </div>
        {problem !== "" && <Alert>{problem}</Alert>}
        <div className="flex justify-end gap-3">
          <TextLink href="/activities" className="self-center px-4">
            {COPY.cancel}
          </TextLink>
          <Button type="submit" busy={pending} disabled={pending}>
            {saveLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

export { ActivityEditor };
