# Profile

## use_case_days_signed_in

- **Intent:** See how many distinct days they have visited while signed in.
- **Prerequisites:** a signed-in user.
- **Steps:**
  - They visit a visible page and open Profile.
  - They visit again on the same UTC date, including in other tabs or devices.
  - They return on another UTC date with their existing session.
- **Outcome:** Profile shows their private Days signed in total in its own card between Experience and Events, using singular or plural wording, with the first tracked date and the UTC rule. A UTC date counts once across tabs, devices and sessions, and a visit that opens Profile counts in its total. Reporting a visit never holds up the page's controls. The next date counts without another sign-in. Foreground interaction after midnight qualifies; leaving an idle page open does not. Signed-out visits, failed sign-ins, prefetches and background polling create no dates. Tracking begins with the first qualifying visit after release; earlier dates are not inferred. The total survives sign-out and deployments, is isolated from other accounts regardless of quest membership, and adds no experience or events or streak activity.

## use_case_bestiary

- **Intent:** Look back on the monsters they have slain and see their progress toward mastery.
- **Prerequisites:** a signed-in user.
- **Steps:**
  - They open Profile.
  - They read the Bestiary after Events.
- **Outcome:** the private card shows the total slain and every monster in roster order, with its line, attack power, hit points and slaying count. A slain monster shows the date and place of its latest slaying. A quest name links to the quest while it is open to the user. A monster they have yet to slay says **Not yet slain** and shows its unlock circle if they have not reached it.
- **Mastery:** Each unlocked or previously slain monster has a **Mastery** meter below its slaying details, starting at **0 of 10**. It advances by one per slaying. At 10 slayings it reads **★ Mastered** and stays at **10 of 10** as the slaying count increases.
- **Variations:**
  - A slaying in a shared quest counts for everyone still in the fight when the monster fell.
  - Unchecking the hit that slew the monster takes back the slaying while the fight's result can still change. If the count drops below 10, the monster is no longer mastered.
  - Fled fights and defeats leave the meter unchanged.
  - With no slayings, the card explains how to start a fight from the Badlands.
  - On a phone, each monster's row stacks and fits the screen.
