# Health

The conventions for these cases are in [the index](README.md#conventions).

## use_case_health

The user keeps up their tasks to protect and restore their health.

- **Prerequisites:** [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks).
- **Steps:**
  - They start a Badlands fight and let a day pass without checking off a daily task.
  - They check off the missed period in its cadence grid on Home.
  - They check off a recurring task for the current period and a one-off task.
  - They check their health on Home.
- **Outcome:** Home shows health out of 100 and experience toward the next circle. Health starts full. Only recurring check-offs heal. Each restores 3 health, up to 100, to the quest owner and everyone who is a member when the check-off is made. The user's check-offs and essay word saves in scope can hit the monster. Against the current monster roster, a check-off or 100 words deal 2 damage when the monster is weak against that kind of work. Replay keeps fractions of a hit point. A monster can attack for each missed recurring task at the midnight that ends its period, bite at the user's midnight, or attack for 1 health per 50 words short of the daily goal, rounded up. A late check-off counts in its period and can take back missed-task damage. Unchecking takes back its healing for every recipient and its damage to the monster. Health and solo fight outcomes replay from the work and the fight's start, flee and closing times.
- **Variations:**
  - With no fight, a missed task costs no health.
  - A check-off by any quest member saves the period for the quest owner and members. Healing happens at the time of the check-off, even for an earlier period.
- **Next:**
  - [`use_case_home_streaks`](home.md#use_case_home_streaks): check off a recurring task on Home to save its period.
