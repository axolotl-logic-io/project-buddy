# Fights

The conventions for these cases are in [the index](README.md#conventions).

## use_case_home_fight

The user fights a monster while keeping up their recurring tasks.

- **Prerequisites:** [`use_case_home_streaks`](home.md#use_case_home_streaks).
- **Steps:**
  - They choose **Badlands** from Home or the site panel.
  - They choose **Fight** for a monster under **Within reach**.
- **Outcome:** the Home fight starts immediately. The Fight card on the Badlands and Home shows the monster's name and line, a meter of its hit points, its attack power, Flee and the health at stake at each quest's next midnight. Focus moves to the monster's name on the Badlands. The fight covers every recurring task of the Active quests open to the user, including tasks added or made recurring during the fight. A missed period costs the monster's attack power. The user's own recurring check-offs count as hits, each for 1 hit point. A late check-off counts in its period. A check-off from another member saves the period.
- **Variations:**
  - The unlocked monsters show their attack power, hit points and any slaying count from the Bestiary. Locked monsters show their unlock circles under **Farther out**.
  - When health is 0 or there is no recurring task in scope, the Badlands explains how to heal or make a task recurring.
  - When a fight is already in progress, the Badlands shows the fight above the other monsters.
- **Next:**
  - `use_case_slay_monster`: wear down the monster's hit points.
  - [`use_case_activity_log`](health.md#use_case_activity_log): read the fight's events and what is at stake tonight.

## use_case_quest_fight

The owner and members fight one monster using a quest's recurring tasks.

- **Prerequisites:** [`use_case_quest_panel`](quests.md#use_case_quest_panel). The quest is Active, has a recurring task and has no fight in progress. The person starting the fight has health above 0.
- **Steps:**
  - From the quest panel's Fight card, the owner or a member chooses **Fight a monster**.
  - In the Badlands for the quest, they choose **Fight** for a monster their circle unlocks.
- **Outcome:** they return to the quest, where the Fight card shows the quest's monster, shared hit points, attack power and the damage at stake. Each recurring check-off by a participant hits the monster. Each missed period damages each participant who had joined before it ended. The Home version of the Badlands lists the user's quest fights with links to the quests, and the Activity Log names the quest on the fight's rows.
- **Variations:**
  - Life can have a quest fight.
  - A member who joins during a fight can fight with the group. Leaving or being removed takes a member out of the fight without a result.
  - A task in both a Home fight and a quest fight does 1 damage to each monster when checked off. A missed period takes damage from both monsters.
  - Completing or abandoning the quest ends its fight as fled. Restoring the quest leaves the fight ended.
- **Next:**
  - `use_case_slay_monster`: slay the quest's monster together.
  - `use_case_defeated`: see who the monster defeated.
  - `use_case_flee`: end the fight for the group.

## use_case_slay_monster

The user slays a monster by checking off recurring tasks.

- **Prerequisites:** `use_case_home_fight`.
- **Steps:**
  - They check off enough recurring tasks to use up the monster's hit points.
  - They read the Slaying in the Activity Log.
- **Outcome:** the fight ends at the last hit. The user earns the monster's total hit points in experience and keeps their current health. The Badlands offers another fight if they can start one.
- **Variations:**
  - Unchecking the last hit while this is their latest fight reopens it and takes back the Slaying and its experience, unless later hits still suffice.
  - Starting another fight in the same scope preserves the previous fight's result.
  - In a quest fight, everyone still fighting when the monster is slain earns the Slaying.
- **Next:** [`use_case_bestiary`](profile.md#use_case_bestiary) to see how many of each monster they have slain.

## use_case_defeated

The user sees that a monster defeated them and learns how to recover.

- **Prerequisites:** `use_case_home_fight`.
- **Steps:**
  - They miss a period whose damage brings their health to 0.
  - They open the Badlands and see how to heal.
- **Outcome:** the fight ends at the attack, the Activity Log records who defeated them, and the Badlands tells them to check off one-off tasks to heal. They can start another fight once their health is above 0 and they have a recurring task in scope.
- **Variation:** a defeated member stops taking damage and dealing hits in the quest fight. The fight continues until all participants are defeated, the monster is slain or someone flees.

## use_case_flee

The user ends a fight before it would otherwise end.

- **Prerequisites:** `use_case_home_fight`.
- **Steps:**
  - They choose **Flee** on the Fight card.
  - They choose **Undo** if they want to return to the fight.
- **Outcome:** Flee ends the fight immediately and damage stops. The Activity Log records that they fled. Undo takes back Flee and the fight replays with the periods that ended since then.
- **Variation:** anyone still in a quest fight can flee for everyone. The Activity Log names who fled.
