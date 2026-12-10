# Experience

## use_case_experience

- **Intent:** See what they have done grow into experience and circles.
- **Prerequisites:** a signed-in user with an Active quest open to them.
- **Steps:**
  - They add an imprint to a scroll by hand, send a message, check off a task, write in an essay, complete the quest and slay a monster.
  - They open Profile from the site panel and read its Experience card and Events.
  - They uncheck the task, and later restore the quest.
- **Outcome:** Events lists counts for Adding, Checking off, Completing quests, Writing and Slaying. An imprint added by hand, by a message or by Quick Add earns 1 experience. The tasks supplied by a [quest template](quests.md#use_case_new_quest) earn no experience when the quest starts. Checking off any task earns 3, and completing a quest earns 9. Each Writing event earns 1 experience for a hundred words of an essay’s highest day total, as [the Essay word count use case](essays.md#use_case_essay_word_count) describes. Slaying earns the monster's total hit points in experience. The card shows their circle in a ring that fills toward the next circle, its title, starting at Circle 1 · Initiate, a bar toward the next circle, how much more experience that circle needs and the next title to reach. Events lists each kind in descending order of experience earned. A kind with no events shows what its first event is worth. On a phone the card stacks and every kind takes the page's width. Unchecking the task or restoring the quest takes back its event from whoever earned it, whoever does it. Unchecking the last hit of their latest fight can take back the Slaying and its experience until they start another fight. Midnight unchecks a recurring task without taking its event back, and checking it off again earns another. Removing an imprint keeps its event. Each event belongs to the user who did it, in a shared quest too. Reading Profile makes no model request.

## use_case_experience_feedback

- **Intent:** See the experience, healing, damage dealt, new circle and slain monster that an action brings.
- **Prerequisites:** a signed-in user with an open task.
- **Steps:** They check off the task.
- **Outcome:** A brief notice below the page header shows “+3 experience”. It also shows how much health the check-off restored, up to “+3 health”, and “2 damage dealt” if the check-off hit a monster from the current roster. Saving essay words that hit a monster shows the damage they dealt the same way. Each value appears only when it is above zero. A gain that reaches a new circle adds “Reached Circle 2 · Initiate”, with the circle’s title. A hit that slays a monster adds “Slew the Snooze Imp”, beside its drawing. Experience, a new circle and a slaying are gold, healing is green and damage dealt is red. At viewport widths of 360 pixels and above, the monster’s drawing appears beside the damage dealt and the slaying. The message slides into place and stays still when reduced motion is on. With Experience sounds on ([`use_case_choose_sounds`](appearance.md#use_case_choose_sounds)), a soft chime plays with it: a single tone for 1 or 2 experience, a rising swell for 3 to 8, and a rising harp for 9 or more, each range starting at what a check-off and a completed quest are worth. A gain that reaches a new circle plays a slow, mystical swell instead. An action that earns several events plays one sound for its total; experience taken back plays nothing. Their progress toward the next circle is visible on Home and Profile.
