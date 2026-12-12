# Fights

The conventions for these cases are in [the index](README.md#conventions).

## use_case_badlands_fight

The user fights a monster while keeping up their tasks.

- **Prerequisites:** the user has health above 0, no fight in progress and work in scope that can hit the monster.
- **Steps:**
  - They choose **Badlands** from Home or the site panel.
  - They choose **Fight** for an unlocked monster.
- **Outcome:** the Badlands fight starts immediately and focus moves to **View fight on Home**. The Fight card shows the monster's Badlands artwork, name and meter, with **Flee** below the artwork. Like the player's health bar, the monster's meter has its label, bar and count on one row. The meter counts words for monsters that are weak only to saved essay words. The stat sheet lists the monster's weakness and attack. The fight covers the user's tasks and essays in Active quests open to them.
- **Variations:**
  - The monster grid starts with the cards. On unlocked cards, the monster's name is on the left and its **Fight** button, when shown, is on the right of the same row. The cards list hit points first in the stat sheet and show any Slayings at the foot. Locked cards show their unlock circles. The foot of the page credits the art.
  - The Badlands disables a monster's Fight button when its scope offers no work that hits it and says what to add. At 0 health it links to recurring tasks on Home below the grid.
  - A one-off task checked off before the fight can hit if the user unchecks it and checks it off again during the fight.
  - When the user is already fighting, a notice above the grid shows the current monster's portrait, tells them to finish their fight before choosing another and links to their Fight card on Home.
- **Next:**
  - `use_case_slay_monster`: wear down the monster's hit points.
  - [`use_case_activity_log`](health.md#use_case_activity_log): read the fight's events and what is at stake tonight.

## Monster roster

The Badlands shows each unlocked monster as a trading card with its artwork above its name and a stat sheet for **Hit points**, **Weak against** and **Attack**. The stat sheet spans the card's width beneath the monster's name. The attack has the same description as on the Fight card. Work that matches the monster’s weakness deals 2 damage per check-off or per 100 saved essay words. The monster is immune to other work. Each recurring check-off restores 3 health, up to 100, to the quest owner and members, in or out of combat.

| Circle | Monster | Weak against | Hit points | Attack |
| --- | --- | --- | --- | --- |
| 1 | Skeleton | Any check-off | 6 | Deals 7 damage at midnight |
| 6 | Ghoul | Recurring check-offs | 9 | Deals 4 damage per missed recurring task |
| 11 | Draugr | Essay words | 15 | Deals 1 damage per 50 words below the daily goal of 350 (round up) |
| 16 | Revenant | Any check-off | 24 | Deals 14 damage at midnight |
| 21 | Wraith | Recurring check-offs | 30 | Deals 7 damage per missed recurring task |
| 26 | Lich | Essay words | 45 | Deals 1 damage per 50 words below the daily goal of 700 (round up) |

New fights have no deadline. The Bestiary includes recorded Slayings of earlier monsters. Existing fights keep their original monster and deadline.

## use_case_slay_monster

The user slays a monster by dealing enough damage with work in scope.

- **Prerequisites:** `use_case_badlands_fight`.
- **Steps:**
  - They deal enough damage with check-offs or saved essay words to reach the monster's hit points.
  - They read the Slaying in the Activity Log.
- **Outcome:** the fight ends at the last hit. The user earns the monster's total hit points in experience and keeps their current health, including any healing from the last check-off. The Fight card shows the fight result in the monster's place: **Slain**, the experience earned and any health lost during the fight, with **Fight a monster** to start another. The Badlands offers another fight if they can start one.
- **Variations:**
  - Unchecking the last hit while the fight’s result can still change reopens it and takes back the Slaying and its experience, unless later hits still suffice. Unchecking a recurring task also takes back its healing for everyone who received it.
  - Starting another solo fight closes the previous slot.
  - Every solo fight result uses the same layout on the Fight card: **Slain**, **Defeated**, **Fled** or **Escaped**, a sentence about how it ended and its effects on the user. The result comes from the same events as the Activity Log.
- **Next:** [`use_case_bestiary`](profile.md#use_case_bestiary) to see how many of each monster they have slain.

## Timed fights

Fights started under the previous roster still use their deadline. Burnout Wisp gives fighters 3 days, Heel Hound 5, Someday Spectre 7 and Backlog Wyvern 10. Each day is 24 hours from the fight’s start. The Fight card shows the time left on Home. The Badlands shows the time left beside the link to the active solo fight.

If time runs out with the monster still standing, it escapes. The Fight card shows the result as **Escaped**, and the Badlands says the monster escaped below the grid. The Activity Log records it for fighters still in the fight. Expiration itself costs no health and earns no Slaying experience. A midnight attack can still land exactly at the deadline. The user can start another solo fight as soon as they are otherwise eligible.

Check-offs must be made before the deadline to hit. A late check-off can still save a missed period while the fight’s result can change. Unchecking a hit can reveal that time ran out if it takes back the Slaying after the deadline. Starting another solo fight closes the previous slot. 

## use_case_defeated

The user sees that a monster defeated them and learns how to recover.

- **Prerequisites:** `use_case_badlands_fight`.
- **Steps:**
  - A midnight attack brings their health to 0.
  - They open the Badlands and see how to heal.
- **Outcome:** the fight ends at the attack and the Activity Log records who defeated them. The Fight card shows the result as **Defeated** with the health lost. The Fight card and the Badlands tell them to check off recurring tasks to heal and link to the streaks on Home. A recurring check-off in a quest open to them can heal them even after defeat. They can start another fight once their health is above 0 and they have work in scope that can hit the monster.

## use_case_flee

The user leaves their fight.

- **Prerequisites:** `use_case_badlands_fight`.
- **Steps:**
  - They choose **Flee** on the Fight card on Home or in the quest panel.
  - They choose **Undo** if they want to return to the fight.
- **Outcome:** Flee ends the fight immediately and damage stops. The Activity Log records that they fled. The Fight card shows the result as **Fled** with any health lost. The flee message and **Undo** clear when the card shows a different fight. Undo takes back Flee and the fight replays with the periods that ended since then. The undo confirmation clears when the user leaves the page. A timed fight can be restored only before its original deadline.

## use_case_word_fight

The user saves essay words to fight a monster.

- **Prerequisites:** an essay in scope and a monster weak against essay words.
- **Steps:** start the fight in the Badlands, save words in the essay and check Home or the Activity Log.
- **Outcome:** each save that raises the essay's highest total for the quest day counts toward the writer's daily goal. Words saved during the fight hit Draugr and Lich at 2 damage per 100 words. The Fight card shows progress toward the goal and the attack due at midnight. The Activity Log records word hits and any shortfall damage. Writing more than the goal can still hit the monster.
