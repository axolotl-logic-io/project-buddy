# Health

The conventions for these cases are in [the index](README.md#conventions).

## use_case_health

The user keeps up their tasks to keep their health up.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They open Home.
  - They let a day pass without checking off a daily task.
  - They check off a task today, and check off a square for that task on an earlier day from Home's Streaks.
  - They follow one of the Today card's lines.
- **Outcome:** Home shows their health as a red bar, out of 100, above a gold bar for their progress through their circle, with their experience after it. Each bar has its name before it, Health and their circle, and its value after it. Under the bars, their circle's title and the experience the next circle needs come before a link to Profile's Experience card. Health starts full. Each day, week or month of a recurring task in an Active quest open to them that ends without a check-off costs them 2 health at the midnight that ends it, in the quest owner's time zone. Checking off a task heals them 1. A check-off of a recurring task made later for an earlier period counts as made in that period. It takes back that period's damage, as if they never missed it: the damage leaves their health, the Today card and the Activity Log. It heals and earns as a check-off on time, at the end of that period, before the midnight that ended it, and their health is worked out as if it happened then. So today's health can rise by the period's 2 damage and the 1 healing, and healing lost at full health then stays lost. Unchecking the period takes back the healing and experience and brings the damage back. Health stays between 0 and 100, so healing at full health is lost. The Today card has two lines: the damage missed tasks did at last midnight, naming the tasks, and the healing today's check-offs gave, naming the tasks. A check-off for an earlier period heals on that period's day, not today. Each line is one line high and cut off with an ellipsis, so the card never changes height, and each opens its day in the Activity Log. Unchecking a task takes back its healing with its experience. Home shows each change's health after it and after a reload. Screen readers announce the health bar as a meter with its value.
- **Variations:**
  - With no damage or healing today, each line says so.
  - In a shared quest, a missed period damages everyone it is open to, a member only for periods that end after they joined, and healing goes to whoever checked the task off. A check-off for an earlier period, by anyone in the quest, takes back that period's damage for everyone it damaged, and heals only whoever checked it off.
  - A quest that is completed, abandoned or no longer open to them does no damage.
- **Next:**
  - `use_case_activity_log`: see each day's damage and healing.

## use_case_activity_log

The user sees what changed their health and experience, day by day.

- **Prerequisites:** `use_case_health`.
- **Steps:**
  - They open the Activity Log from Home's Today card.
  - They choose Health, then Experience, then Everything.
  - They follow Earlier days.
- **Outcome:** the Activity Log sits under Home in the breadcrumbs, and Home's row of Quests, the Grimoire and the Timer doesn't link to it. It shows their health and experience as Home's two bars, with how damage and healing work. Below them, a table for each day, today first, has a row where the day started, with their health and experience then, a row for each of the day's events and damage, in order, and a row where the day ended, or Now for today, under a double rule. Each row shows its time in their time zone, what happened, its quest, and what it did to their health and to their experience, in their own columns. A late check-off, made after the period it was for, sits on the last day of that period, at its end, before the Midnight that ended it, and says the day it was made. A circle it reached sits after it, on the same day. Items added to one list one after another share a row. Damage is at Midnight, at the end of the day it closes. A row marks each circle they reached. Today ends with what is at stake at midnight: each quest's recurring tasks not yet done, Tonight, with the damage they will do. Each day's heading has its name, its date and the day's change of health and experience. Health narrows the tables to the rows that changed their health, and Experience to those that changed their experience. Each page shows seven days with rows, and Earlier days goes to the seven before them. On a phone the time column hides, the Health and Experience columns keep only their icons, and nothing scrolls sideways.
- **Variations:**
  - Days before their health began don't show.
  - A row whose task, list or quest is gone, or no longer open to them, says so.
- **Next:**
  - [`use_case_home_streaks`](home.md#use_case_home_streaks): check off a task on Home to heal.
