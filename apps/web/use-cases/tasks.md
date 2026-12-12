# Tasks

A task is an imprint in a task scroll ([`use_case_list_types`](lists.md#use_case_list_types)). On a Tasks scroll, each task has check-off controls and a task number.

## use_case_change_tasks

The user checks off, unchecks and edits the quest's tasks.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest), with tasks in a scroll.
- **Steps:**
  - The user opens a scroll that holds tasks.
  - The user checks off a task, unchecks a checked-off one, adds one, edits one, moves one up or down, or removes one.
- **Outcome:** tasks show compact rows with square check-off controls, and the controls say "Check off" and "Uncheck". Each row's menu shows its stable task number. The task's text and **Edit task** in its menu both open the Edit task dialog. The dialog starts with the task’s saved text and cadence. Choose **Save** to keep both together or **Cancel** to discard both draft changes. Each change shows at once, before the server replies. It makes no model request. Checking off or unchecking a task updates its checkbox and offers **Undo**. For other changes, the page says what changed and offers **Undo**. If the server refuses it, the change is undone. Undo puts the scroll back as it would be without that change, keeping later ones: a task edited again since keeps its newer text, a task removed since stays removed, and a task whose old neighbour was removed since goes back at the end. When nothing that change did is left to undo, Undo says so and changes nothing. A change refused for a reason, such as a missing task, says why in the same quiet line. A change that failed, because it couldn't be saved or the quest is no longer available, is an alert in the danger colour with the alert icon, announced at once. Checked-off tasks sit under Done, with their count, after the open ones. The owner and accepted members share the tasks. Anyone else's quest, a pending invitee's or a removed member's included, looks exactly like one that doesn't exist, and they can't change its tasks.

## use_case_tasks_panel

- **Intent:** Open a Tasks scroll directly from a quest's Overview.
- **Steps:** Follow the scroll's name from Overview.
- **Outcome:** The scroll opens with its name as the heading and a search box named for the scroll. The user can search or add a task there.

## use_case_recurring_tasks

The user sets how often a task repeats when adding or editing it.

- **Prerequisites:** a task scroll in an Active quest open to the user, their own or one they are a member of.
- **Steps:** the user opens **Edit task** from the task's text or its menu. In the dialog, they open **Repeat** and choose **Repeat daily**, **Repeat weekly**, **Repeat monthly** or **One-off**, then choose **Save**. They can also edit the text in the same save. **Cancel** keeps the saved text and cadence.
- **Outcome:** A recurring task shows a repeat icon, named by its cadence, such as "Repeats weekly". Choosing **One-off** and saving removes the repeat icon. The page confirms the save and offers **Undo**. When the task's next period starts in the quest owner's time zone ([`use_case_set_time_zone`](accounts.md#use_case_set_time_zone)), a checked-off recurring task reads as unchecked again, keeping its text, number and place: a daily task at midnight, a weekly one at midnight on Monday and a monthly one at midnight on the 1st. A checked-off one-off task stays checked off. Starting a new period takes back no experience, and checking the task off again earns it again.
- **Variations:**
  - The user can also set the cadence from **Repeat** beside **Add** in a task scroll's search box, or in the **Add** dialog of a task scroll pinned on Overview. Each visit to the scroll starts on **One-off**. In the search box, the hint names the cadence, Add or Enter adds the task already recurring, and the choice stays after an add and after Escape clears the field. In the Add dialog, Add adds the task already recurring and closes the dialog, and the next dialog starts on One-off. Undo removes the task.
  - The user can add a task already recurring from its cadence's section on Home, Dailies, Weeklies or Monthlies ([`use_case_home_add_recurring_task`](home.md#use_case_home_add_recurring_task)).
  - The **Repeat** picker is available for tasks.
  - A task checked off this week that changes from daily to weekly stays checked off until Monday.
  - Midnight is the same for everyone in a shared quest: the owner's.
- **Next:**
  - `use_case_daily_streaks`: see how often each recurring task gets done.

## use_case_daily_streaks

The user sees how many days, weeks or months in a row they have checked off each recurring task.

- **Prerequisites:** `use_case_recurring_tasks`.
- **Steps:**
  - On Home, the user finds the task under its cadence.
- **Outcome:** Home shows the task’s streak and its recent check-offs. A check-off by any quest member counts toward the streak. An open period keeps the previous streak until that period ends. Each day starts at midnight in the quest owner’s time zone, each week on Monday and each month on the 1st.
- **Next:** [Use the recurring task grids on Home](home.md#use_case_home_streaks).
