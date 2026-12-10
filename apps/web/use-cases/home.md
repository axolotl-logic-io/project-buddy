# Home

The conventions for these cases are in [the index](README.md#conventions).

## use_case_home_streaks

The user sees, and keeps up, every recurring task's streak in one place.

- **Prerequisites:** a signed-in user.
- **Steps:**
  - They open Home: the site's address with no path, or Home in the site panel. Signing in lands there.
  - They check off a square for a task in any of the last seven days, weeks or months, or uncheck one.
  - They follow a quest's name.
- **Outcome:** Home starts with a row of links to Quests, the Grimoire, the Timer and the Badlands, each with its icon. The Grimoire's link shows only once the user turns on Rites ([`use_case_turn_on_rites`](accounts.md#use_case_turn_on_rites)). On a phone the four links still fit on one line. Below them are their health and experience as two bars. During a fight, its Fight card appears below the bars. A quest fight says “Quest fight · QUEST_NAME” and links to the quest ([`use_case_join_fight`](fights.md#use_case_join_fight)). Next, Home always shows **Dailies**, **Weeklies** and **Monthlies**. Each section says when its period starts again. Each section lists each Active quest open to them that has a recurring task of that cadence, oldest first. Each quest's name links to it, with its count of those tasks, such as "· 2 weekly". Each of those tasks has a row: a square for each of the last seven periods, up to the one that holds the newest quest day among the quests, and its streak in days, weeks or months. Every section has the same columns, so they line up. A day's column is named by its weekday and day of the month, and today's by Today; a week's by its Monday, such as "Mon 23" over "Nov"; and a month's by its name. The current period's column stands out. A square is filled when someone checked off the task in that period, and empty when not. Checking off a square in the quest's current period checks off the task itself, as in its scroll, and earns its experience. Checking off a square in an earlier period adds a check-off for that period that counts as made in it: it takes back the period's damage for anyone in a fight and earns experience at the end of the period. It hits their monster if they were fighting it then and the task is in scope ([`use_case_health`](health.md#use_case_health)). Unchecking one takes back every check-off in that period, with its hits and experience, and the period's damage returns. The streak follows either change, which shows at once and stays after a reload. A period that ended before the task was added has a dashed square and can still be checked off: it earns experience, and has no damage to take back or monster to hit. A period that starts after its quest's today can't be checked off. Screen readers announce each square's task and period, and whether it is checked off. The health and experience bars sit in a card with rounded corners, and so do any Fight card, each cadence and **Coming Up**. The bars' card follows the links directly. A rule separates each section after that from the next: the bars with any Fight card, each cadence, and **Coming Up**. The rules under the bars and any Fight card, and above **Coming Up**, are ornamented. The ones between the cadences are quiet: a thin line that fades at both ends. On a phone each task's name sits above its squares, with its streak beside them, and nothing scrolls sideways.
- **Variations:**
  - One-off tasks are available in their quest scrolls.
  - An empty section says “No daily tasks yet.”, “No weekly tasks yet.” or “No monthly tasks yet.” in place of the grid.
  - If a task scroll is available, each section ends with its add button. See [`use_case_home_add_recurring_task`](#use_case_home_add_recurring_task).
  - A member sees the shared quest's streaks too, with days in the owner's time zone.
  - A quest that isn't open to them never shows, and its days can't be changed from Home.
- **Next:**
  - [`use_case_daily_streaks`](tasks.md#use_case_daily_streaks): see a task's streak chain in its scroll.
  - [`use_case_view_quests`](quests.md#use_case_view_quests): go to Quests, which sits under Home.
  - `use_case_home_dates`: see dates below the recurring task grids.

## use_case_home_add_recurring_task

The user adds a recurring task to a task scroll from Home.

- **Prerequisites:** a task scroll in an Active quest open to the user.
- **Steps:**
  - They choose **Add daily imprint**, **Add weekly imprint** or **Add monthly imprint** in the corresponding section: Dailies, Weeklies or Monthlies.
  - In the dialog, they type the task in the focused field and choose a scroll.
  - They can change how often the task repeats. The cadence starts on daily, weekly or monthly according to the section they opened it from. They can also choose **One-off**.
  - They choose **Add** or press Enter in the field.
- **Outcome:** a recurring task appears in the section for its chosen cadence and at the end of its scroll with a repeat icon. A one-off task appears in its scroll. The add follows the scroll's text rules and earns 1 experience. The section names the added task and its destination, with **Undo**. The dialog closes and focus returns to the add button. The scroll menu shows task scrolls in every Active quest open to the user, including shared quests, as “QUEST_NAME › SCROLL_NAME”. Quests are oldest first, with each quest's scrolls in their saved order. The menu starts on the scroll of the newest task of this cadence the user added, if that scroll is available. Otherwise it starts on Life's Tasks scroll, or the first available scroll.
- **Variations:**
  - Escape or Cancel closes the dialog without adding and returns focus to the add button.
  - A refused add shows the problem and keeps the text.
  - A user with no available task scrolls sees the sections without add buttons.
- **Next:**
  - [`use_case_home_streaks`](#use_case_home_streaks).

## use_case_home_dates

The user sees every date coming up in one place.

- **Prerequisites:** [`use_case_date_lists`](lists.md#use_case_date_lists), with a date in an Active quest.
- **Steps:**
  - They open Home.
  - They follow a date's quest name.
- **Outcome:** below the recurring task grids, **Coming Up** lists every date of today or later in the Active quests open to them, in one timeline in day order. Each row has the date's leaf, its text and, under the text, how far off it is, such as "Today" or "in 3 days", and its quest's name, which links to the quest. A screen reader can identify each row by its text, full day, and quest. The calendar leaf gives the full day before the countdown. A date on today is highlighted and its text is bold. Past dates never show. Each date's today is its quest's, in the owner's time zone. On a phone a long text or quest name wraps, and nothing scrolls sideways.
- **Variations:**
  - With no date coming up, **Coming Up** says to add dates to Life's Dates scroll, or to a Dates scroll in another Active quest.
  - If a Dates scroll is available, **Coming Up** ends with its add button. See [`use_case_home_add_date`](#use_case_home_add_date).
  - A member sees the shared quest's dates too, with days in the owner's time zone.
  - A quest that isn't Active, or isn't open to them, never shows.
- **Next:**
  - [`use_case_home_add_date`](#use_case_home_add_date): add a date without opening its quest.
  - [`use_case_date_lists`](lists.md#use_case_date_lists): add or change dates in their scroll.

## use_case_home_add_date

The user adds a date to a Dates scroll from Home.

- **Prerequisites:** a Dates scroll in an Active quest open to the user.
- **Steps:**
  - They choose **Add imprint** under **Coming Up**.
  - In the dialog, they type the date's text in the focused field and choose a scroll.
  - They choose **Add** or press Enter in the field.
  - In **Add imprint to QUEST_NAME › SCROLL_NAME**, they choose its day and choose **Add imprint**.
- **Outcome:** the dialog starts on the quest's today, with the text still editable. Once added, the date appears in **Coming Up** in day order, if its day is today or later, and in its scroll. The add follows the scroll's text rules and earns 1 experience. **Coming Up** names the added date, its destination and its day, with **Undo**. Both dialogs close and focus returns to the add button. The scroll menu shows Dates scrolls in every Active quest open to the user, including shared quests, as “QUEST_NAME › SCROLL_NAME”. Quests are oldest first, with each quest's scrolls in their saved order. The menu starts on the scroll of the newest date the user added, if that scroll is available. Otherwise it starts on Life's Dates scroll, or the first available scroll.
- **Variations:**
  - Closing the day picker without adding returns focus to the text field in the first dialog and keeps the draft.
  - A date that the scroll already has on that day, coming up, is refused in the dialog.
  - Escape or Cancel in the first dialog returns focus to the add button.
  - A user with no available Dates scrolls sees **Coming Up** without an add button.
- **Next:**
  - [`use_case_home_dates`](#use_case_home_dates).
  - [`use_case_date_lists`](lists.md#use_case_date_lists): change the date's day in its scroll.
