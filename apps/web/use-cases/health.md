# Health

The conventions for these cases are in [the index](README.md#conventions).

## use_case_health

The user keeps up their tasks to protect and restore their health.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They start a Home fight and let a day pass without checking off a daily task.
  - They check off the missed period in Home's Streaks.
  - They check off a one-off task.
  - They follow one of the Today card's lines.
- **Outcome:** Home shows health as a red meter out of 100 and experience as a gold bar. Their circle, progress to the next circle and link to Profile sit with the bars. Health starts full. A recurring task missed during a fight costs the monster's attack power at the midnight that ends the period in the quest owner's time zone. A check-off for an earlier period takes back that period's damage and counts as a hit if it lands inside the user's fight. A one-off task has no period and never costs health. Its check-off heals 1, up to 100, and also hits if the task is in scope and the check-off counts during the user’s time in the fight. Unchecking takes back the healing, takes back the hit while the fight’s result can still change, and restores any damage for a missed period. The Today card names the monsters and tasks behind today's damage, and the tasks behind today's healing. Each line opens the day in the Activity Log that lists what it names.
- **Variations:**
  - With no fight, a missed task costs no health.
  - In a shared quest, a member takes damage only for periods that end after they joined. A check-off by anyone in the quest saves the period. A hit or healing belongs to the person who checked off the task.
  - In a shared quest whose owner's midnight falls during the member's today, in the member's time zone, the damage it does is under today in the member's Activity Log, and the damage line opens today.
  - A quest that is completed, abandoned or no longer open to the user does no damage in their current fight.
- **Next:**
  - `use_case_activity_log`: see each day's damage and healing.

## use_case_activity_log

The user sees what changed their health and experience, day by day.

- **Prerequisites:** `use_case_health`.
- **Steps:**
  - They open the Activity Log from Home's Today card.
  - They choose Health, then Experience, then Everything.
  - They follow Earlier days.
- **Outcome:** the Activity Log sits under Home in the breadcrumbs, and Home's row of Quests, the Grimoire and the Timer doesn't link to it. It shows their health and experience as Home's two bars, with how damage and healing work. Below them, a table for each day, today first, has a row where the day started, with their health and experience then, a row for each of the day's events and damage, in order, and a row where the day ended, or Now for today, under a double rule. Each row shows its time in their time zone, what happened, its quest, and what it did to their health and to their experience, in their own columns. A late check-off, made after the period it was for, sits on the last day of that period, at its end, before the Midnight that ended it, and says the day it was made. A circle it reached sits after it, on the same day. Items added to one list one after another share a row. Damage is at Midnight, at the end of the day it closes. A row marks each circle they reached. Damage rows name the monster and the missed tasks. The log shows when a fight starts and when it ends in Slaying, defeat or Flee. It identifies check-offs that hit the monster, including a one-off hit on the same row as its healing. It also shows the experience earned from Slaying. Tonight lists unchecked recurring tasks in a fight whose periods end at the next midnight, with their damage at the monster's attack power. Each day's heading has its name, its date and the day's change of health and experience. Health narrows the tables to the rows that changed their health, and Experience to those that changed their experience. Each page shows seven days with rows, and Earlier days goes to the seven before them. On a phone the time column hides, the Health and Experience columns keep only their icons, and nothing scrolls sideways.
- **Variations:**
  - Days before their health began don't show.
  - A row whose task, list or quest is gone, or no longer open to them, says so.
- **Next:**
  - [`use_case_home_streaks`](home.md#use_case_home_streaks): check off a recurring task on Home to save its period.
