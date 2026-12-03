# Home

The conventions for these cases are in [the index](README.md#conventions).

## use_case_home_streaks

The user sees, and keeps up, every recurring task's streak in one place.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They open Home: the site's address with no path, or Home in the site panel. Signing in lands there.
  - They check off a square for a task in any of the last seven days, weeks or months, or uncheck one.
  - They follow a quest's name.
- **Outcome:** Home starts with a row of links to Quests, the Grimoire, the Timer and the Badlands, each with its icon. On a phone the four links still fit on one line. Below them are their health and experience as two bars. During a fight, its Fight card appears below the bars. A quest fight says “Quest fight · QUEST_NAME” and links to the quest ([`use_case_join_fight`](fights.md#use_case_join_fight)). The Today card shows damage and healing on two lines that open the Activity Log ([`use_case_health`](health.md#use_case_health)). Next, Streaks has a card for each cadence with a recurring task: Every day, Every week and Every month, each saying when its period starts again. Each card lists each Active quest open to them that has a recurring task of that cadence, oldest first. Each quest's name links to it, with its count of those tasks, such as "· 2 weekly". Each of those tasks has a row: a square for each of the last seven periods, up to the one that holds the newest quest day among the quests, and its streak in days, weeks or months. Every card has the same columns, so they line up. A day's column is named by its weekday and day of the month, and today's by Today; a week's by its Monday, such as "Mon 23" over "Nov"; and a month's by its name. The current period's column stands out. A square is filled when someone checked off the task in that period, and empty when not. Checking off a square in the quest's current period checks off the task itself, as in its list, and earns its experience. Checking off a square in an earlier period adds a check-off for that period that counts as made in it: it takes back the period's damage for anyone in a fight and earns experience at the end of the period. It hits their monster if they were fighting it then and the task is in scope ([`use_case_health`](health.md#use_case_health)). Unchecking one takes back every check-off in that period, with its hits and experience, and the period's damage returns. The streak follows either change, which shows at once and stays after a reload. A period that ended before the task was added, or that starts after its quest's today, can't be checked off. Screen readers announce each square's task and period, and whether it is checked off. On a phone each task's name sits above its squares, with its streak beside them, and nothing scrolls sideways.
- **Variations:**
  - With no recurring task in an Active quest, Streaks says how to make one.
  - A cadence with no recurring task has no card.
  - A member sees the shared quest's streaks too, with days in the owner's time zone.
  - A quest that isn't open to them never shows, and its days can't be changed from Home.
- **Next:**
  - [`use_case_daily_streaks`](tasks.md#use_case_daily_streaks): see a task's streak chain in its list.
  - [`use_case_view_quests`](quests.md#use_case_view_quests): go to Quests, which sits under Home.
  - `use_case_home_tallies`: keep tallies up to date below Streaks.

## use_case_home_tallies

The user keeps every tally's daily counts up to date in one place.

- **Prerequisites:** [`use_case_tally_lists`](lists.md#use_case_tally_lists).
- **Steps:**
  - They open Home.
  - They choose a tally's total on any of the last seven dates, enter its new total and save it.
  - They choose a tally's Increment, enter an amount and add it.
- **Outcome:** below Streaks, Tallies lists each Active quest open to them that has a tally, oldest first. Each quest's name links to it, with its count of tallies. Each tally has a row: its name with its total under it, its day total on each of the last seven dates, up to the newest quest day among the quests, and Increment. Today's column is named Today. Saving a day's new total replaces that day's; Increment adds to the tally's quest's today. The row and the total follow at once, before the server replies, and stay after a reload. If the server refuses the change, they go back, the field opens again with the amount, and the page says why. A date after its quest's today shows no total and can't be changed. Amounts follow the same rules as on the tally's card. Screen readers announce each day's tally, weekday, date and total. On a phone each tally's name sits above its days, with Increment beside them, and nothing scrolls sideways.
- **Variations:**
  - With no tally in an Active quest, Tallies says how to make one.
  - A member sees the shared quest's tallies too, with days in the owner's time zone.
  - An essay shows in its quest's group like a tally, with its word count under its name and its day totals, read-only and without Increment, as [`use_case_essay_word_count`](essays.md#use_case_essay_word_count) describes.
  - A quest that isn't open to them never shows, and its tallies can't be changed from Home.
- **Next:**
  - [`use_case_tally_lists`](lists.md#use_case_tally_lists): open a tally list to see each tally's bars.
  - `use_case_home_tasks`: check off one-off tasks below Tallies.

## use_case_home_tasks

The user sees, and checks off, every one-off task in one place.

- **Prerequisites:** [`use_case_change_tasks`](tasks.md#use_case_change_tasks), with a one-off task in an Active quest.
- **Steps:**
  - They open Home.
  - They check off a task, then choose Undo.
  - They follow a quest's name.
- **Outcome:** below Tallies, Tasks lists each Active quest open to them that has a one-off task to show, oldest first. Each quest's name links to it, with its count of open tasks. Under it are its open one-off tasks, in the quest's list order. Checking off a task does the same as in its list and earns the same experience. The task leaves Tasks at once, before the server replies, focus moves to the next task, and the page says what changed, with Undo, which brings it back at once, unchecks it and takes the experience back. If the server refuses a check-off, the task comes back where it was and the page says why. The change stays after a reload, and the task stays checked off in its list. Recurring tasks show under Streaks instead, and list items in other kinds of list never show.
- **Variations:**
  - With no one-off task to show, Tasks says how to add one.
  - A member sees the shared quest's tasks too, with days in the owner's time zone.
  - A quest that isn't open to them never shows, and its tasks can't be changed from Home.
- **Next:**
  - [`use_case_change_tasks`](tasks.md#use_case_change_tasks): edit, reorder or remove a task in its list.
  - `use_case_home_dates`: see the dates coming up below Tasks.

## use_case_home_dates

The user sees every date coming up in one place.

- **Prerequisites:** [`use_case_date_lists`](lists.md#use_case_date_lists), with a date in an Active quest.
- **Steps:**
  - They open Home.
  - They follow a date's quest name.
- **Outcome:** below Tasks, Coming up lists every date of today or later in the Active quests open to them, in one timeline in day order. Each row has the date's leaf, its text and, under the text, how far off it is, such as "Today" or "in 3 days", and its quest's name, which links to the quest. A screen reader can identify each row by its text, full day, and quest. The calendar leaf gives the full day before the countdown. A date on today is highlighted and its text is bold. Past dates never show. Each date's today is its quest's, in the owner's time zone. On a phone a long text or quest name wraps, and nothing scrolls sideways.
- **Variations:**
  - With no date coming up, Coming up says to add dates to Life's Dates list, or to a Dates list in another Active quest.
  - A member sees the shared quest's dates too, with days in the owner's time zone.
  - A quest that isn't Active, or isn't open to them, never shows.
- **Next:**
  - [`use_case_date_lists`](lists.md#use_case_date_lists): add or change dates in their list.
