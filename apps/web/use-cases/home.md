# Home

The conventions for these cases are in [the index](README.md#conventions).

## use_case_home_streaks

The user sees, and keeps up, every recurring task's streak in one place.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They open Home: the site's address with no path, or Home in the site panel. Signing in lands there.
  - They check off a square for a task in any of the last seven days, weeks or months, or uncheck one.
  - They follow a quest's name.
- **Outcome:** Home starts with a row of links to Quests, the Grimoire, the Timer and the Badlands, each with its icon. On a phone the four links still fit on one line. Below them are their health and experience as two bars. During a fight, its Fight card appears below the bars. A quest fight says “Quest fight · QUEST_NAME” and links to the quest ([`use_case_join_fight`](fights.md#use_case_join_fight)). Next are **Dailies**, **Weeklies**, and **Monthlies**. Each card says when its period starts again. Each card lists each Active quest open to them that has a recurring task of that cadence, oldest first. Each quest's name links to it, with its count of those tasks, such as "· 2 weekly". Each of those tasks has a row: a square for each of the last seven periods, up to the one that holds the newest quest day among the quests, and its streak in days, weeks or months. Every card has the same columns, so they line up. A day's column is named by its weekday and day of the month, and today's by Today; a week's by its Monday, such as "Mon 23" over "Nov"; and a month's by its name. The current period's column stands out. A square is filled when someone checked off the task in that period, and empty when not. Checking off a square in the quest's current period checks off the task itself, as in its list, and earns its experience. Checking off a square in an earlier period adds a check-off for that period that counts as made in it: it takes back the period's damage for anyone in a fight and earns experience at the end of the period. It hits their monster if they were fighting it then and the task is in scope ([`use_case_health`](health.md#use_case_health)). Unchecking one takes back every check-off in that period, with its hits and experience, and the period's damage returns. The streak follows either change, which shows at once and stays after a reload. A period that ended before the task was added, or that starts after its quest's today, can't be checked off. Screen readers announce each square's task and period, and whether it is checked off. On a phone each task's name sits above its squares, with its streak beside them, and nothing scrolls sideways.
- **Variations:**
  - One-off tasks are available in their quest lists.
  - With no recurring task in an Active quest, Home says how to make one.
  - A cadence with no recurring task has no card.
  - A member sees the shared quest's streaks too, with days in the owner's time zone.
  - A quest that isn't open to them never shows, and its days can't be changed from Home.
- **Next:**
  - [`use_case_daily_streaks`](tasks.md#use_case_daily_streaks): see a task's streak chain in its list.
  - [`use_case_view_quests`](quests.md#use_case_view_quests): go to Quests, which sits under Home.
  - `use_case_home_dates`: see dates below the recurring task grids.

## use_case_home_dates

The user sees every date coming up in one place.

- **Prerequisites:** [`use_case_date_lists`](lists.md#use_case_date_lists), with a date in an Active quest.
- **Steps:**
  - They open Home.
  - They follow a date's quest name.
- **Outcome:** below the recurring task grids, **Coming Up** lists every date of today or later in the Active quests open to them, in one timeline in day order. Each row has the date's leaf, its text and, under the text, how far off it is, such as "Today" or "in 3 days", and its quest's name, which links to the quest. A screen reader can identify each row by its text, full day, and quest. The calendar leaf gives the full day before the countdown. A date on today is highlighted and its text is bold. Past dates never show. Each date's today is its quest's, in the owner's time zone. On a phone a long text or quest name wraps, and nothing scrolls sideways.
- **Variations:**
  - With no date coming up, **Coming Up** says to add dates to Life's Dates list, or to a Dates list in another Active quest.
  - A member sees the shared quest's dates too, with days in the owner's time zone.
  - A quest that isn't Active, or isn't open to them, never shows.
- **Next:**
  - [`use_case_date_lists`](lists.md#use_case_date_lists): add or change dates in their list.
