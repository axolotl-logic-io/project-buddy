# Home

The conventions for these cases are in [the index](README.md#conventions).

## use_case_home_streaks

The user sees, and keeps up, every recurring task's streak in one place.

- **Prerequisites:** a signed-in user.
- **Steps:**
  - They open Home: the site's address with no path, or Home in the site panel. Signing in lands there.
  - They check off a square for a task in any of the last seven days, weeks or months, or uncheck one.
  - They follow a quest's name.
- **Outcome:** Home starts with a row of links to Quests, the Grimoire, the Timer and the Badlands, each with its icon. On a phone the four links still fit on one line. Below them are their health and experience as two bars. During a fight, its Fight card appears below the bars. A quest fight says “Quest fight · QUEST_NAME” and links to the quest ([`use_case_join_fight`](fights.md#use_case_join_fight)). Below the bars, a link opens the Activity Log ([`use_case_health`](health.md#use_case_health)). Next, Streaks always shows Every day, Every week and Every month. Each card says when its period starts again. Each card lists each Active quest open to them that has a recurring task of that cadence, oldest first. Each quest's name links to it, with its count of those tasks, such as "· 2 weekly". Each of those tasks has a row: a square for each of the last seven periods, up to the one that holds the newest quest day among the quests, and its streak in days, weeks or months. Every card has the same columns, so they line up. A day's column is named by its weekday and day of the month, and today's by Today; a week's by its Monday, such as "Mon 23" over "Nov"; and a month's by its name. The current period's column stands out. A square is filled when someone checked off the task in that period, and empty when not. Checking off a square in the quest's current period checks off the task itself, as in its list, and earns its experience. Checking off a square in an earlier period adds a check-off for that period that counts as made in it: it takes back the period's damage for anyone in a fight and earns experience at the end of the period. It hits their monster if they were fighting it then and the task is in scope ([`use_case_health`](health.md#use_case_health)). Unchecking one takes back every check-off in that period, with its hits and experience, and the period's damage returns. The streak follows either change, which shows at once and stays after a reload. A period that ended before the task was added, or that starts after its quest's today, can't be checked off. Screen readers announce each square's task and period, and whether it is checked off. On a phone each task's name sits above its squares, with its streak beside them, and nothing scrolls sideways.
- **Variations:**
  - One-off tasks are available in their quest lists.
  - An empty card says “No daily tasks yet.”, “No weekly tasks yet.” or “No monthly tasks yet.” in place of the grid.
  - If a task list is available, each card ends with its add button. See [`use_case_home_add_recurring_task`](#use_case_home_add_recurring_task).
  - A member sees the shared quest's streaks too, with days in the owner's time zone.
  - A quest that isn't open to them never shows, and its days can't be changed from Home.
- **Next:**
  - [`use_case_daily_streaks`](tasks.md#use_case_daily_streaks): see a task's streak chain in its list.
  - [`use_case_view_quests`](quests.md#use_case_view_quests): go to Quests, which sits under Home.
  - `use_case_home_tallies`: keep tallies up to date below Streaks.

## use_case_home_add_recurring_task

The user adds a recurring task to a task list from Home.

- **Prerequisites:** a task list in an Active quest open to the user.
- **Steps:**
  - They choose **Add daily task**, **Add weekly task** or **Add monthly task** on the corresponding Streaks card.
  - They type the task in the focused field and choose a list.
  - They choose **Add** or press Enter in the field.
- **Outcome:** the task appears under its quest in the card and at the end of its list with a repeat icon. The add follows the list's text rules and earns 1 experience. The card names the added task and its destination, with **Undo**. The field clears and keeps focus, and the list stays selected. The list menu shows task lists in every Active quest open to the user, including shared quests, as “QUEST_NAME › LIST_NAME”. Quests are oldest first, with each quest's lists in their saved order. The menu starts on the list of the newest task of this cadence the user added, if that list is available. Otherwise it starts on Life's Tasks list, or the first available list.
- **Variations:**
  - Pressing Esc closes the row and returns focus to the add button.
  - Leaving the row closes it if the field is empty. The row stays open if it contains text.
  - A refused add shows the problem and keeps the text.
  - A user with no available task lists sees the cards without add buttons.
- **Next:**
  - [`use_case_home_streaks`](#use_case_home_streaks).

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
  - `use_case_home_dates`: see the dates coming up below Tallies.

## use_case_home_dates

The user sees every date coming up in one place.

- **Prerequisites:** [`use_case_date_lists`](lists.md#use_case_date_lists), with a date in an Active quest.
- **Steps:**
  - They open Home.
  - They follow a date's quest name.
- **Outcome:** below Tallies, Coming up lists every date of today or later in the Active quests open to them, in one timeline in day order. Each row has the date's leaf, its text and, under the text, how far off it is, such as "Today" or "in 3 days", and its quest's name, which links to the quest. A screen reader can identify each row by its text, full day, and quest. The calendar leaf gives the full day before the countdown. A date on today is highlighted and its text is bold. Past dates never show. Each date's today is its quest's, in the owner's time zone. On a phone a long text or quest name wraps, and nothing scrolls sideways.
- **Variations:**
  - With no date coming up, Coming up says to add dates to Life's Dates list, or to a Dates list in another Active quest.
  - A member sees the shared quest's dates too, with days in the owner's time zone.
  - A quest that isn't Active, or isn't open to them, never shows.
- **Next:**
  - [`use_case_date_lists`](lists.md#use_case_date_lists): add or change dates in their list.
