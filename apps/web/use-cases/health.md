# Health

The conventions for these cases are in [the index](README.md#conventions).

## use_case_health

The user keeps up their tasks to protect and restore their health.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They start a Badlands fight and let a day pass without checking off a daily task.
  - They check off the missed period in its cadence grid on Home.
  - They check off a recurring task for the current period and a one-off task.
  - They open the Activity Log from the site panel.
- **Outcome:** Home shows health out of 100 and experience toward the next circle. Health starts full. Only recurring check-offs heal. Each restores 3 health, up to 100, to the quest owner and everyone who is a member when the check-off is made. The fighter's own check-offs and essay word saves in scope can hit the monster. Against the current monster roster, a check-off or 100 words deal 2 damage when the monster is weak against that kind of work. Replay keeps fractions of a hit point. A monster can attack for each missed recurring task at the midnight that ends its period, bite at the user's midnight, or attack for 1 health per 50 words short of the daily goal, rounded up. A late check-off counts in its period and can take back missed-task damage. Unchecking takes back its healing for every recipient and its damage to the monster. Health and fight outcomes replay from the work and the fight's start, leave, flee and closing times.
- **Variations:**
  - With no fight, a missed task costs no health.
  - In a shared quest, a member takes damage only for periods that end after they joined. A check-off by anyone in the quest saves the period. The hit belongs to the person who checked off the task. Healing happens at the time of the check-off, even for an earlier period.
  - In a shared quest whose owner's midnight falls during the member's today, in the member's time zone, the damage it does is under today in the member's Activity Log.
  - A quest that is completed, abandoned or no longer open to the user does no damage in their current fight.
- **Next:**
  - `use_case_activity_log`: see each day's damage and healing.

## use_case_activity_log

The user sees what changed their health and experience, day by day.

- **Prerequisites:** `use_case_health`.
- **Steps:**
  - They choose **Activity Log** under **You** in the site panel.
  - They choose Health, then Experience, then Everything.
  - They follow Earlier days.
- **Outcome:** The Activity Log sits under Home in the breadcrumbs. It shows their health and experience as Home's two bars, with how damage and healing work. Below them, a table for each day, today first, has a row where the day started, with their health and experience then, a row for each of the day's events and damage, in order, and a row where the day ended, or Now for today, under a double rule. Each row shows its time in their time zone, what happened, its quest, and what it did to their health and to their experience, in their own columns. A late check-off, made after the period it was for, sits on the last day of that period, at its end, before the Midnight that ended it, and says the day it was made. A circle it reached sits after it, on the same day. Items added to one scroll one after another share a row. Damage is at Midnight, at the end of the day it closes. A row marks each circle they reached. Damage rows name the monster and the missed tasks, bite or word shortfall. The log shows the monster's preset at the start of a fight and the result at its end. It shows what each word save or check-off did to the monster and how much the check-off healed. If a late check-off heals, its healing appears in a separate row at the time it was made. It also shows the experience earned from Slaying. Tonight lists the damage due at midnight from unchecked tasks, bites and words still short of the goal. Each day's heading has its name, its date and the day's change of health and experience. Health narrows the tables to the rows that changed their health, and Experience to those that changed their experience. Each page shows seven days with rows, and Earlier days goes to the seven before them. On a phone the time column hides, the Health and Experience columns keep only their icons, and nothing scrolls sideways.
- **Variations:**
  - Days before their health began don't show.
  - A row whose task, scroll or quest is gone, or no longer open to them, says so.
- **Next:**
  - [`use_case_home_streaks`](home.md#use_case_home_streaks): check off a recurring task on Home to save its period.
