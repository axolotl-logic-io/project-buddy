# Project Buddy glossary

Use these terms in code, copy, prompts, docs and issues so the same words describe the same behavior. Use the full term on first mention and in standalone labels. Shorten it when the surrounding text makes the meaning clear. For workflows and examples, see the [web use cases](../apps/web/use-cases/README.md).

## Quests and sharing

### Quest

A workspace for something the user wants to learn, make or do, or for their daily work. A quest has an owner, a status and its lists. List items belong to the quest's lists and persist across performances. [Quest use cases](../apps/web/use-cases/quests.md)

### Quest template

A built-in choice that supplies the starting lists and list items for a quest. **Starter** gives the quest a Tasks list with three one-off tasks, an empty Ideas list and an empty Dates list. **Blank** starts with no lists. Choosing a template leaves Life as it is. [New quest use case](../apps/web/use-cases/quests.md#use_case_new_quest)

### Quest panel

The panel beside a quest's pages. Its top band holds only the toggle. Under the band, the quest's [next task](#next-task) stays pinned, with the time left while the quest's Timer runs. Below it, folder tabs divide the rest: **Quest** holds a link to the quest's **Members** and the quest's status controls, **Fight** holds the **Fight card**, and **Timer** holds the Timer. On an essay's pages an **Essay** tab comes first. The panel keeps its last tab in this browser. Its Fight card offers **Flee** to a fighter, **Join** for an existing fight or **Fight a monster** to open the [Badlands](#badlands) for the quest. It docks on wide screens and opens as a drawer on phones. [Open quest use case](../apps/web/use-cases/quests.md#use_case_open_quest), [Quest panel use case](../apps/web/use-cases/quests.md#use_case_quest_panel)

### Life

The quest every user has for the things they do every day. Each user has exactly one, made when they sign up or sign in without one, named Life, with a Tasks list, an Ideas list and a Dates list. Quests pins it above their other quests with how many of its recurring tasks are done today and one of those not done yet, suggested at random to check off. Life stays Active. [Life use case](../apps/web/use-cases/quests.md#use_case_life)

### Quest status

The state of a quest: **Active** for ongoing work, **Completed** for finished work and **Abandoned** for work the user has stopped pursuing. **Complete** and **Abandon** keep the quest's contents. **Restore quest** returns it to Active. Pending describes an invitation. [Quest status use cases](../apps/web/use-cases/quest-status.md)

### Resting

An Active quest with nothing happening in it for 30 days. Quests marks it Resting; it is still Active. [Quests use case](../apps/web/use-cases/quests.md#use_case_view_quests)

### Quest owner

The account that started the quest. The owner can work in the quest and manage sharing. The owner always retains access, including when membership changes. [Quest member powers](../apps/web/use-cases/quest-members.md#use_case_quest_member_powers)

### Quest member

An account that has accepted an invitation to the quest. Members share the quest's lists and performances with the owner and may join its fight. They can rename the quest, change its status, start or stop a performance, invite others and remove other members. A member's own rites and other quests keep their existing access rules. [Quest member access](../apps/web/use-cases/quest-members.md#use_case_quest_member_access)

### Private and shared quests

A **private** quest has only its owner. A **shared** quest has at least one quest member. A quest's overview says **Private** or **Shared**. Wherever quests are listed or chosen, a shared quest is marked **Shared**, or **Shared by** its owner's name for a member. [Quest member access](../apps/web/use-cases/quest-members.md#use_case_quest_member_access)

### Quest invitation

An offer sent to an email address to join a specific quest. A **pending invitee** can see their invitation in **Pending**. Accepting grants quest access and declining closes the invitation. An invitation to an address without an account sets aside an invited account for that address. [Quest invitation use cases](../apps/web/use-cases/quest-members.md)

### Quest open to a user

A quest the user owns or has joined as a quest member. Use **open to** for access and **Active** for quest status. A quest that is closed to the user behaves like a missing quest. [Private data use case](../apps/web/use-cases/accounts.md#use_case_private_data)

## Lists and list items

### List

A named, ordered collection of list items in a quest. Every list belongs to one quest, and its name is unique in that quest, ignoring case and surrounding spaces. A user can move an item list to another Active quest from its settings. The site supports **plain**, **task**, **quick note**, **tally** and **Dates** lists. Each list type names its list items on screen: items, tasks, notes, tallies or dates. Changing between these types converts every list item in the list. The site refuses the change when an item's text is too long for the new type. A list changed to Dates gives every list item today's quest day, and a list changed from Dates drops their days. Themed wording belongs in a rite's replies rather than in the glossary. [List use cases](../apps/web/use-cases/lists.md)

A [Zotero Collection list](#zotero-collection-list) is a list of another kind: its list items are references that come from Zotero. An [Essay](ESSAY-GLOSSARY.md#essay) is another: an outline of topics and paragraphs that cites those references. The [Essay glossary](ESSAY-GLOSSARY.md) defines its terms.

### List item

Anything in a list. A list item has its list's type. To **move** a list item is to place it in another list within an Active quest open to the user. The source quest must also be open to them. It keeps its text and notes and takes the new list's type, and the site refuses the move when the text is too long for that type. To **split** a list item is to replace it with two or more list items in its place. The first keeps its identity, such as its task number, and its notes. The others are new. [List types use case](../apps/web/use-cases/lists.md#use_case_list_types) and [Split use case](../apps/web/use-cases/lists.md#use_case_split_list_item)

### Task

A list item in a task list: a piece of work the user has committed to. To **check off** a task is to mark it done. To **uncheck** it is to make it open again. A task number identifies a task within its quest and stays the same when the task moves to another task list in the same quest. A task that moves to another quest gets the next task number there and keeps its repeat, checkmarks and streak. [Task use cases](../apps/web/use-cases/tasks.md)

### Next task

The first open task in the quest, taking its task lists in order and each list's tasks in their saved order. A quest with no open tasks has no next task. A pointing hand marks it on the quest's Overview and in the quest panel, which links to its task list. [Next task use case](../apps/web/use-cases/tasks.md#use_case_ask_whats_next)

### Quick note

A list item in a quick note list: a thought of up to 1000 characters, on several lines if needed, that shows the date it was added. It can have [notes](#note) of its own. A plain item or a task takes one line of up to 200 characters.

### Tally

A list item in a tally list: a count of something done each day, such as words written, mantras recited or books read. A tally has a **day total** on each quest day, 0 until it changes. To **increment** a tally is to add an amount to today's day total. Its **total** is the sum of all its day totals. Amounts can be fractional or negative, and show decimal places only when they aren't 0. Changing a tally earns no experience. A tally takes one line of up to 200 characters. [Tally list use case](../apps/web/use-cases/lists.md#use_case_tally_lists)

### Date

A list item in a Dates list: one line of up to 200 characters with a calendar day, such as a deadline or a birthday. A Dates list shows its dates in day order, and dates on the same day in the order they were added. Each date shows a calendar leaf with its month and day of the month, and says how far off it is, such as _Today_ or _in 3 days_. Days are quest days, so a date becomes **past** when its day ends in the quest owner's time zone. A Dates list folds its past dates under **Past**. Two dates are the same only when they have the same text and the same day. Adding a date earns 1 experience, and changing its day earns none. A date is never called an event, which is a word for [experience](#event). [Dates list use case](../apps/web/use-cases/lists.md#use_case_date_lists)

### Quick Add

The panel, open from any page, that adds a list item to a list of an Active quest without opening the quest. The item takes the list's type. Into a task list, the task can be added checked off, as checking it off does. Into a Dates list, a second step asks for the date's day. [Quick Add use case](../apps/web/use-cases/lists.md#use_case_quick_add)

### Add box

The field under a quest's name on its Overview that searches the quest's lists and adds list items to whichever of them is chosen under it, one after another. While the chosen list is a task list, a cadence menu beside Add chooses whether the next task is one-off or repeats daily, weekly or monthly. Its New list opens a two-step dialog: the first step chooses the list's type, and the second names the list or sets up a Zotero Collection list. It works as the search box on a List page does: into a Dates list, it opens the dialog that chooses the new date's day. Unlike Quick Add, it adds only to the quest that is open. [Open quest use case](../apps/web/use-cases/quests.md#use_case_open_quest)

### Pinned list

A list a quest shows in full under **Pinned** on its Overview, under the add box, in the order its pins were dragged to. Pins are shared by everyone in the quest. Under Pinned, **All lists** is a table of all the quest's lists, where each row's pin pins its list at the end of Pinned or unpins it. A quest's first list starts pinned; a list made later starts unpinned. A pinned list is not a pinned quest, which is Life on Quests. [Pin lists use case](../apps/web/use-cases/quests.md#use_case_pin_lists)

### List page

The page for one of a quest's lists, open from its name on Overview, pinned or in All lists. Its **search box** narrows the list to the list items that contain what the user types, and Enter adds that text as a new list item unless the list already has it. On a task list, the search box has the same cadence menu as the add box on Overview. The gear beside the list's name shows its settings. A list item's text opens its page in a new tab, and its link shows a count when the item has notes. Its action menu has **Edit**. [Quest lists use case](../apps/web/use-cases/lists.md#use_case_quest_lists)

### List item page

The page for one list item, open from its text on a List page or Overview. It shares the quest frame, links back to the item's list, and holds the item's controls and notes. [List item page use case](../apps/web/use-cases/lists.md#use_case_list_item_page)

### Note

A plain-text entry on a list item of up to 4000 characters, with one paragraph per line. Everyone in the quest can read and change it on the list item page. A note follows its list item when it moves. A [quick note](#quick-note) is itself a list item. Notes on a Zotero reference sync with Zotero. [Notes on list items use case](../apps/web/use-cases/lists.md#use_case_note_list_item)

## Zotero lists

See the [Zotero use cases](../apps/web/use-cases/zotero.md) for workflows.

### Zotero connection

Permission a user grants Project Buddy through [Zotero's OAuth authorization flow](https://www.zotero.org/support/dev/web_api/v3/oauth). The quest owner chooses **Connect Zotero** in the New list dialog, after choosing Zotero Collection as the type, and approves access in Zotero. Each Project Buddy account has at most one Zotero connection, and Project Buddy keeps its credentials on the server. The connection lets Project Buddy read collections, their references and the references' notes, and asks for permission to change the library, so that **Sync** can send notes and checkmarks.

### Zotero Collection list

A list linked to one collection from the connected Zotero account. The quest owner chooses the collection from their personal library when they set up the list, and chooses **Create and sync** to import it. Each imported reference is a read-only list item displayed as a Modern Language Association (MLA) Works Cited entry. The list's search box and its Filter menu narrow the references: the menu can hide checked references, show only the ones with notes, or show the unchecked ones and the ones with notes, for the person viewing the page alone. [Filter references use case](../apps/web/use-cases/zotero.md#use_case_filter_zotero_references) The references start in Works Cited order, and the quest owner and quest members can reorder them; everyone in the quest shares the order, which stays in Project Buddy. They can also [bury](#buried) references they are done with for now. The list takes no new list items and stays out of Quick Add, moves and performances. Zotero supplies the reference text and determines which references belong to the list.

### Buried

The section under a Zotero Collection list that holds the references someone in the quest has set aside with **Bury**, like a task list's **Done**. A buried reference leaves the list's count on the List page and Overview. It keeps its place in the list's order, so **Unbury** puts it back there. Burials are shared with the quest and stay in Project Buddy: Zotero never sees them. [Bury a reference use case](../apps/web/use-cases/zotero.md#use_case_bury_zotero_reference)

### Zotero sync

An import or refresh that the quest owner starts. **Sync** on the List page imports additions, updates references, and removes entries that have left the collection. Until someone reorders the list, it puts the references in Works Cited order; after that, it keeps their order and adds new references at the end. It also sends waiting notes to Zotero and reads the references' notes. For a checkable Zotero Collection list, it also sends waiting checkmark changes to Zotero and reads which references have the checkmark tag. The List page shows the last successful sync time.

### Checkmark tag

The Zotero tag the quest owner specifies when they make a Zotero Collection list **Checkable**. A synced reference is checked when it has that tag and unchecked when it lacks it. The quest owner and quest members can check or uncheck references. They share the resulting changes, which wait until the quest owner's next **Sync** sends them as tag additions or removals. The tag belongs to the Zotero item and follows it across collections. Checking a reference earns no task experience.

### Reference note

A Zotero child note on a reference in a Zotero Collection list. The List page shows it beside its Works Cited entry, keyed by a small roman numeral. The quest owner and quest members can add notes and edit plain ones; each waits until the quest owner's next **Sync** sends it to Zotero. [Note a reference use case](../apps/web/use-cases/zotero.md#use_case_note_zotero_reference)

## Days and streaks

### Quest day

A day in a quest, from one midnight to the next in the quest owner's time zone. Everyone in the quest shares the owner's days. A quest's weeks start on Monday and its months on the 1st, each at that midnight. Nothing runs at midnight: each read of a task works out whether it is still checked off in its current day, week or month. [Recurring task use case](../apps/web/use-cases/tasks.md#use_case_recurring_tasks)

### Time zone

The time zone whose midnight starts a new quest day in each quest the user owns. The user chooses it on sign-up, starting at the browser's own, and can change it in Settings. An account made before time zones has UTC. [Set time zone use case](../apps/web/use-cases/accounts.md#use_case_set_time_zone)

### Recurring task

A task marked to do again in every period of its **cadence**: daily, weekly or monthly, in any quest. When its next period starts (the next midnight, Monday or 1st of the month) it reads as unchecked again if it is checked off, keeping its task number and place in its list. A **one-off task** stays checked off. [Recurring task use case](../apps/web/use-cases/tasks.md#use_case_recurring_tasks)

### Streak

A run of consecutive periods of a recurring task's cadence (days, weeks or months) in each of which someone checked it off. A period without a check-off breaks the run. [Daily streak use case](../apps/web/use-cases/tasks.md#use_case_daily_streaks)

### Home

The signed-in landing page at the site's root, above Quests, the Grimoire, the Timer and the [Badlands](#badlands) in the breadcrumbs. It links to those places, then shows the user's health and experience as two bars. During a [fight](#fight), its Fight card follows the bars. A quest fight links to the quest. Then **Dailies**, **Weeklies** and **Monthlies** always show, each with the recurring tasks of its cadence in the Active quests open to them. Each grid covers the last seven periods of its cadence. The user can check off tasks in those periods, including before the task was added. Each can add a recurring task of its cadence to a chosen task list. **Coming Up** follows with every date of today or later in those quests, in day order, each with its quest's name. It can add a date to a chosen Dates list, asking for its day as Quick Add does. [Home streaks use case](../apps/web/use-cases/home.md#use_case_home_streaks), [Home dates use case](../apps/web/use-cases/home.md#use_case_home_dates), [Home add date use case](../apps/web/use-cases/home.md#use_case_home_add_date)

## Rites and performances

### Rite

A named way to add list items to a list and reply to the user. A **rite definition** supplies the name, a first message, a list of replies and a **reply order**. The order is **in order**, **random, with repeats** or **random, without repeats**. Without repeats, the rite uses each reply once before it uses any again. A rite either **loops**, starting its replies again after the last, or **concludes** with a **final reply** that ends the performance. The site writes the messages for stopping a performance, and for a message the list can't hold, from the rite's name and the list's type. The built-in rites are **Capture**, which confirms each message, and **Brainstorm**, which replies with brainstorming cues without repeats. Both loop. Either can be performed on any list. [Customize rite use case](../apps/web/use-cases/grimoire.md#use_case_customize_rite)

### First message

The rite's opening line in a performance, shown before anyone sends a message. It tells the user what the rite does and what to send. It can use the rite's name and the list's name.

### Reply

The rite's answer to a message in a performance, chosen from the rite's reply list in the rite's reply order. The browser chooses and shows the reply at once. The server checks that the rite could give that reply, and chooses again if not. A reply can prompt the user with a brainstorming or planning cue that helps them think of more, based on their goals or what they just wrote. Replies can use the rite's name, the list's name, the message's text and its author's name.

### Performance

A rite performed on one list of a quest, from start to stop. Starting a performance saves a **rite snapshot**, a copy of the definition, so editing or forgetting the rite leaves the performance unchanged. The **active performance** is the one in effect for everyone in the quest, and a quest has at most one. **Stop** ends it.

During the active performance, users in the quest send messages. Each message adds one list item to the performance's list, and the rite replies. A message keeps its author's name. [Performance use cases](../apps/web/use-cases/performances.md) and [send a message use case](../apps/web/use-cases/performances.md#use_case_send_message)

### Grimoire

The collection where a user finds built-in rites and manages their own rites. It, and performing rites, is open only to a user who turned on [Rites](#rites-setting) in Settings. A **built-in rite** is a read-only definition supplied by the site. An **own rite** is a private definition that its owner creates or copies and can edit. Quest members share the performances in a quest according to quest access. They do not acquire access to the original private definition. [Grimoire use cases](../apps/web/use-cases/grimoire.md)

### Rites setting

The Features choice in Settings that shows a user the Grimoire and lets them perform rites on their quests' lists. It is off for every account until its user turns it on. With it off, the user sees no rite buttons and no active performance, though list items other members add through a performance still appear in the list. [Turn on Rites use case](../apps/web/use-cases/accounts.md#use_case_turn_on_rites)

### Forgotten rite

An own rite put aside with **Forget**. It appears in the Grimoire's **Forgotten** tab and is unavailable for new performances. **Restore** makes the same definition available again. **Delete forever** permanently removes the definition. Both actions preserve existing rite snapshots. [Retirement use cases](../apps/web/use-cases/retirement.md)

## Accounts and personal progress

### Account

A user's identity and saved data, tied to their email address. Public sign-up creates the account when the user confirms their verification link and supplies a name. An **invited account** is set aside when a quest invitation goes to an address without an account. Its user supplies a name when completing sign-up. [Account use cases](../apps/web/use-cases/accounts.md) and [invitation acceptance](../apps/web/use-cases/quest-members.md#use_case_join_quest_by_link)

### Session

The signed-in state established when a user confirms an emailed link. Signing out ends the current browser's session. Signing out everywhere ends the account's sessions across browsers and devices. [Account use cases](../apps/web/use-cases/accounts.md)

### Event

A tracked action that earns experience: adding a list item, checking off a task, completing a quest, [writing](ESSAY-GLOSSARY.md#writing-experience) a hundred words of an essay in a day, or [Slaying](#slaying). An event belongs to the user who performed it, including in a shared quest. Unchecking a task or restoring a completed quest takes its event back. [Experience use case](../apps/web/use-cases/experience.md#use_case_experience)

### Experience

The weighted sum of a user's events. Adding a list item earns 1 experience. Checking off a task earns 3, and completing a quest earns 9. Each Writing event earns 1 experience. Slaying earns the monster's hit points in experience. Midnight's uncheck of a recurring task preserves experience.

### Circle

The user's level determined by experience. Progress starts at Circle 1, titled Initiate. The **experience ring** shows progress from the current circle's threshold toward the next one. [Experience use case](../apps/web/use-cases/experience.md#use_case_experience)

### Health

A user's standing from 0 to 100. It starts full. Damage in a fight lowers it. Check-offs can heal it. Healing at full health is lost. Reaching 0 takes the user out of their fight. A fight ends in defeat when no fighters remain and at least one was defeated. Each read replays health in order from what happened. Nothing runs at midnight. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Damage

What a [monster](#monster) costs the user when a recurring task's period ends unchecked during their fight. Each missed period costs the monster's attack power at the midnight that ends it in the quest owner's time zone. A fighter takes damage only for periods that end during their time in the fight. A check-off in that period, even when made late, takes back the damage while the fight's result can still change. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Healing

A recurring check-off restores 1 health, up to 100, when the user makes it. A one-off check-off in scope restores 1 during a fight if the monster's stat sheet says so. Unchecking the task takes back its healing and experience. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Activity Log

The page under Home that lists each event and attack since the user's health began. It shows the health and experience changes, starts and results of fights, check-offs that hit a monster, and each day's starting and ending totals. Its days use the user's time zone. Tonight shows damage still at stake for tasks in a fight at their next midnight. [Activity Log use case](../apps/web/use-cases/health.md#use_case_activity_log)

### Days signed in

The private Profile count of distinct dates with a qualifying signed-in visit. Dates use Coordinated Universal Time (UTC), and each date counts once per account across sessions and devices. This count is independent of the user's time zone, streaks and experience. [Days signed in use case](../apps/web/use-cases/profile.md#use_case_days_signed_in)

## Monsters and fights

### Badlands

The page where the user chooses a monster or joins a [quest fight](#quest-fight). It shows the monsters their circle unlocks under **Within reach**, with counts from their Bestiary, and the locked monsters under **Farther out** with the experience still needed to unlock them. Each available monster displays its stat sheet. When the scope has no work that can hit a monster, its Fight button gives the reason. When the user is free to join, it lists open quest fights above **Within reach**. When they can't fight or join, it says why and links to where they can change that. During a fight, it links to the Fight card on Home or in the quest panel. [Badlands fight use case](../apps/web/use-cases/fights.md#use_case_badlands_fight)

### Monster

A creature from the site's fixed roster with a name, a line about it, an ink drawing and a stat sheet. Each unlocks at a set circle. The roster runs from the Snooze Imp and Burnout Wisp through the Spine Beetle, Clutter Gnome, Heel Hound, Someday Spectre, Blank Book, Lapse Crawler, Page Worm, Backlog Wyvern, Busywork Hydra and Ink Kraken.

### Stat sheet

A monster's fixed resistances, attacks, one-off healing, hit points and any time limit.

### Damage kind

The work that can hit a monster. Recurring check-offs, one-off check-offs and saved essay words each count separately.

### Resistance

The multiplier a stat sheet applies to a damage kind. A multiplier of 1 takes full damage, 0.5 takes half and 0 takes none.

### Bite

The fixed health a monster takes at the fighter's midnight, regardless of their work that day.

### Word shortfall

How far a fighter's saved essay words in scope fall short of a monster's daily goal. The monster takes the same share of its attack power, rounded up. Meeting the goal avoids the attack.

### Badge

A decorative drawing in the corner of a monster's medallion or Fight card portrait.

### Fight

An encounter with one monster. A user can be in one fight at a time, either a Badlands fight or a quest fight. Starting a fight needs work in scope that can hit that monster. The stat sheet determines how the fighter and monster deal damage. The fight ends when the monster is slain, no fighters remain or the fight’s deadline arrives.

### Fight deadline

The moment a timed [Fight](#fight) expires if the monster is still standing. Its duration starts when the fight starts and uses 24-hour days. Everyone who joins shares that deadline. When time runs out, the monster escapes and the remaining fighters leave the fight. [Timed fights](../apps/web/use-cases/fights.md#timed-fights)

### Fight result

How the user's latest fight ended: **Slain**, **Defeated**, **Fled** or **Escaped**. The Fight card shows it in the monster's place with a sentence about how it ended, the experience and health it changed and the next thing the user can do. A quest's Fight card shows the quest fight's result and, when the user left it early, their own outcome. It comes from the same events as the Activity Log, so unchecking a task can change it. [Slay a monster use case](../apps/web/use-cases/fights.md#use_case_slay_monster)

### Fighter

A user who starts or joins a fight. Only its fighters take damage, deal hits and earn its Slaying.

### Join

The action that makes the user a fighter in an Active quest's fight. It is available from the quest panel and the Badlands to a user the quest is open to who has health above 0 and no fight in progress. [Join a fight use case](../apps/web/use-cases/fights.md#use_case_join_fight)

### Badlands fight

A fight that covers the tasks and essays of every Active quest open to the user. The user starts it in the [Badlands](#badlands) and can follow it on Home. Starting needs work in scope that can hit the monster, health above 0 and no fight in progress. The latest fight's result can change as the user checks off or unchecks tasks. Starting another fight closes the previous slot. The result still replays from stored facts. [Badlands fight use case](../apps/web/use-cases/fights.md#use_case_badlands_fight)

### Quest fight

A fight that covers the tasks and essays of one quest. Anyone the Active quest is open to can use its Fight card to go to the [Badlands](#badlands) and start its fight if they have health above 0, have no fight in progress and the quest has work that can hit the monster. The user who starts it joins immediately. Others choose Join. One fight can be in progress per quest. Flee takes one fighter out. Leaving the quest, being removed or being defeated also takes a fighter out. [Quest fight use case](../apps/web/use-cases/fights.md#use_case_quest_fight)

### Attack power

The amount of health a monster's attack can take. The stat sheet sets the amount per missed recurring task, per bite or for a day with no words toward the goal.

### Hit points

How much damage a monster can take before it is slain. The Fight card shows the amount left out of the monster's fixed total. If only words hit it, the meter shows words.

### Hit

Damage to a monster from a fighter's check-off or saved essay words in scope after they join and before the deadline. A check-off starts at 1 damage and 100 words start at 1 damage. The monster's resistance multiplies that amount. Replay keeps fractional damage and takes back hits from unchecked tasks.

### Slaying

The event when a hit brings the monster to 0 hit points. The fight ends and everyone still in it earns experience equal to the monster's total hit points and records one slaying in their Bestiary. [Slay a monster use case](../apps/web/use-cases/fights.md#use_case_slay_monster)

### Bestiary

The private Profile card that shows how many times the user has slain each monster, including slayings earned in shared fights. It shows when and where each monster was last slain and its [Mastery](#mastery) meter if the user has unlocked or slain it. Taking back a slaying removes it from the Bestiary. [Bestiary use case](../apps/web/use-cases/profile.md#use_case_bestiary)

### Mastery

Slaying one monster 10 times masters it. The [Bestiary](#bestiary) shows progress toward mastery in a meter for that monster. Further slayings still count toward the slaying total.

### Defeated

The result when damage brings the user to 0 health during a fight. The user leaves the fight and must heal before starting another. [Defeat use case](../apps/web/use-cases/fights.md#use_case_defeated)

### Flee

The action that takes the user out of their fight. A quest fight continues for its other fighters. If the last fighter flees, the fight ends as fled, or as defeat if a fighter was defeated. The user can choose Undo to take back Flee while the fight can still be restored. [Flee use case](../apps/web/use-cases/fights.md#use_case_flee)

## Timer

### Timer schedule

A repeating work and break cycle defined by a fixed start time and the two period lengths. Anyone with its link sees the current period and time remaining. The same schedule can run on the **Timer** page or in a quest's **quest panel**. Sharing the link shares only the schedule. A link may fine-tune either length to any whole number of minutes. [Timer use cases](../apps/web/use-cases/timer.md)

### Global timer

A shared schedule with a common fixed start at the Unix epoch. Signed-in users who choose **Join global timer** with the same work and break lengths join the same schedule at its current period. [Global timer use case](../apps/web/use-cases/timer.md#use_case_timer_join_global)

### Header timer

The global timer's phase and time remaining in the site's header, on every page, while this browser follows the global timer. When the user has an essay, it also shows the current [sprint](ESSAY-GLOSSARY.md#sprint)'s words. It links to the Timer page, where the user can stop following. [Header timer use case](../apps/web/use-cases/timer.md#use_case_timer_header)

### Timer presence

The count of other signed-in accounts recently following the same schedule. The count treats multiple tabs or devices on one account as one and displays no names. [Timer presence use case](../apps/web/use-cases/timer.md#use_case_timer_see_others)

## Sounds

### Sound effects

The soft fantasy sounds the site plays, from three CC BY 4.0 packs, which Credits names. **Timer sounds** play a low bell as each work period begins and a harp as each break begins. **Experience sounds** play a soft chime for experience gained, fuller for a bigger gain, and a slow swell for a new circle. Each kind has a switch that this browser keeps, in Settings and, for Timer sounds, in Timer preferences. Timer sounds start on and experience sounds off. [Choose sounds use case](../apps/web/use-cases/appearance.md#use_case_choose_sounds)
