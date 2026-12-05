# Health

The conventions for these cases are in [the index](README.md#conventions).

## use_case_health

The user keeps up their tasks to protect and restore their health.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They start a Home fight and let a day pass without checking off a daily task.
  - They check off the missed period in Home's Streaks.
  - They check off a recurring task for the current period and a one-off task.
  - They follow one of the Today card's lines.
- **Outcome:** Home shows health as a green meter out of 100 and experience as a gold bar. Healing uses the same green as the health meter. Fight cards show monster hit points in rose, the same color used for damage dealt and taken. Their circle, progress to the next circle and link to Profile sit with the bars. Health starts full. A recurring task missed during a fight costs the monster's attack power at the midnight that ends the period in the quest owner's time zone. A late check-off can take back that period’s damage while the fight’s result can still change. Both kinds of task hit if the task is in scope and the check-off counts during the user’s time in the fight. For a [timed fight](fights.md#timed-fights), the check-off must also be made before the deadline. A recurring check-off heals 1 when made, up to 100, even outside a fight or after defeat. One-off tasks have no missed-period damage or healing. Unchecking takes back healing and, while the fight’s result can still change, takes back hits and restores damage for missed periods. The Today card names the monsters and tasks behind today's damage, and the tasks behind today's healing. Each line opens the day in the Activity Log that lists what it names.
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
  - They open the Site panel and choose **Activity Log** under **You**. They can also open a specific day from Home's Today card.
  - They choose Health, then Experience, then Everything.
  - They follow Earlier days.
- **Outcome:** The Activity Log sits under Home in the breadcrumbs. It shows their health and experience as Home's two bars, with how damage and healing work. Below them, a table for each day, today first, has a row where the day started, with their health and experience then, a row for each of the day's events and damage, in order, and a row where the day ended, or Now for today, under a double rule. Each row shows its time in their time zone, what happened, its quest, and what it did to their health and to their experience, in their own columns. A late check-off, made after the period it was for, sits on the last day of that period, at its end, before the Midnight that ended it, and says the day it was made. A circle it reached sits after it, on the same day. Items added to one list one after another share a row. Damage is at Midnight, at the end of the day it closes. A row marks each circle they reached. Damage rows name the monster and the missed tasks. The log shows when a fight starts and when it ends in Slaying, defeat, Flee or expiration. It identifies check-offs that hit the monster and shows healing from recurring check-offs. If a late check-off heals, its healing appears in a separate row at the time it was made. It also shows the experience earned from Slaying. Tonight lists unchecked recurring tasks whose periods end at the next midnight while the fight can still deal damage. It shows their damage at the monster’s attack power. Each day's heading has its name, its date and the day's change of health and experience. Health narrows the tables to the rows that changed their health, and Experience to those that changed their experience. Each page shows seven days with rows, and Earlier days goes to the seven before them. On a phone the time column hides, the Health and Experience columns keep only their icons, and nothing scrolls sideways.
- **Variations:**
  - Days before their health began don't show.
  - A row whose task, list or quest is gone, or no longer open to them, says so.
- **Next:**
  - [`use_case_home_streaks`](home.md#use_case_home_streaks): check off a recurring task on Home to save its period.
