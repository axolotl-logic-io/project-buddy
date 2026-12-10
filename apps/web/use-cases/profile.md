# Profile

## use_case_bestiary

- **Intent:** Look back on the monsters they have slain and see their progress toward mastery.
- **Prerequisites:** a signed-in user.
- **Steps:**
  - They open Profile.
  - They read the Bestiary after Events.
- **Outcome:** the private card shows the total slain and the six monsters in roster order, followed by any earlier monsters the user has slain. Each entry shows its attacks and hit points. A slain monster shows the date and place of its latest slaying. A quest name links to the quest while it is open to the user. A monster they have yet to slay says **Not yet slain** and shows its unlock circle if they have not reached it.
- **Mastery:** Each unlocked or previously slain monster has a **Mastery** meter below its slaying details, starting at **0 of 10**. It advances by one per slaying. At 10 slayings it reads **★ Mastered** and stays at **10 of 10** as the slaying count increases.
- **Variations:**
  - A slaying in a shared quest counts for everyone still in the fight when the monster fell.
  - Unchecking the hit that slew the monster takes back the slaying while the fight's result can still change. If the count drops below 10, the monster is no longer mastered.
  - Fled fights and defeats leave the meter unchanged.
  - With no slayings, the card explains how to start a fight from the Badlands.
  - On a phone, each monster's row stacks and fits the screen.
