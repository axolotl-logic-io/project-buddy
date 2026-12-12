# Project Buddy glossary

Use these terms in code, copy, prompts, docs and issues so the same words describe the same behavior. Use the full term on first mention and in standalone labels. Shorten it when the surrounding text makes the meaning clear. For workflows and examples, see the [web use cases](../apps/web/use-cases/README.md).

## Quests and sharing

### Quest

A workspace for something the user wants to learn, make or do, or for their daily work. A quest has an owner, a status and its scrolls. Imprints belong to the quest's scrolls. [Quest use cases](../apps/web/use-cases/quests.md)

### Quest template

A built-in choice that supplies the starting scrolls and imprints for a quest. **Starter** gives the quest a Tasks scroll with three one-off tasks, an empty Ideas scroll and an empty Dates scroll. **Blank** starts with no scrolls. Choosing a template leaves Life as it is. [New quest use case](../apps/web/use-cases/quests.md#use_case_new_quest)

### Quest panel

The panel beside a quest's pages. Its top band holds only the toggle. While the quest's Timer runs, a button under the band shows the time left and opens the Timer tab. Folder tabs divide the panel. **Quest** holds a link to the quest's **Members** and the quest's status controls, and **Timer** holds the Timer. On an essay's pages an **Essay** tab comes first. The panel keeps its last tab in this browser. It has no fight controls. It docks on wide screens and opens as a drawer on phones. [Open quest use case](../apps/web/use-cases/quests.md#use_case_open_quest), [Quest panel use case](../apps/web/use-cases/quests.md#use_case_quest_panel)

### Life

The quest every user has for the things they do every day. Each user has exactly one, made when they sign up or sign in without one, named Life, with a Tasks scroll, an Ideas scroll and a Dates scroll. Quests pins its row first among their Active quests, whatever the sort. Life stays Active. [Life use case](../apps/web/use-cases/quests.md#use_case_life)

### Quest status

The state of a quest: **Active** for ongoing work, **Completed** for finished work and **Abandoned** for work the user has stopped pursuing. **Complete** and **Abandon** keep the quest's contents. **Restore quest** returns it to Active. Pending describes an invitation. [Quest status use cases](../apps/web/use-cases/quest-status.md)

### Resting

An Active quest with nothing happening in it for 30 days. Quests marks it Resting; it is still Active. [Quests use case](../apps/web/use-cases/quests.md#use_case_view_quests)

### Quest owner

The account that started the quest. The owner can work in the quest and manage sharing. The owner always retains access, including when membership changes. [Quest member powers](../apps/web/use-cases/quest-members.md#use_case_quest_member_powers)

### Quest member

An account that has accepted an invitation to the quest. Members share the quest's scrolls with the owner. They can rename the quest, change its status, invite others and remove other members. A member's other quests keep their existing access rules. [Quest member access](../apps/web/use-cases/quest-members.md#use_case_quest_member_access)

### Private and shared quests

A **private** quest has only its owner. A **shared** quest has at least one quest member. A quest's overview says **Private** or **Shared**. Wherever quests are listed or chosen, a shared quest is marked **Shared**, or **Shared by** its owner's name for a member. [Quest member access](../apps/web/use-cases/quest-members.md#use_case_quest_member_access)

### Quest invitation

An offer sent to an email address to join a specific quest. A **pending invitee** can see their invitation in **Pending**. Accepting grants quest access and declining closes the invitation. An invitation to an address without an account sets aside an invited account for that address. [Quest invitation use cases](../apps/web/use-cases/quest-members.md)

### Quest open to a user

A quest the user owns or has joined as a quest member. Use **open to** for access and **Active** for quest status. A quest that is closed to the user behaves like a missing quest. [Private data use case](../apps/web/use-cases/accounts.md#use_case_private_data)

## Scrolls and imprints

### Scroll

A named place in a quest for imprints, Zotero references or an essay. Every scroll belongs to one quest, and its name is unique in that quest, ignoring case and surrounding spaces. A scroll for imprints has one type. The choices are **Plain**, **Tasks**, **Notes**, **Tallies** and **Dates**. A user can move any of these scrolls to another Active quest from its settings. Changing between these types converts every imprint in the scroll. The site refuses the change when an imprint's text is too long for the new type. A scroll changed to Dates gives every imprint today's quest day, and a scroll changed from Dates drops their days. [Scroll use cases](../apps/web/use-cases/lists.md)

A [Zotero Collection scroll](#zotero-collection-scroll) imports references from Zotero. An [Essay](ESSAY-GLOSSARY.md#essay) is another: an outline of topics and paragraphs that cites those references. The [Essay glossary](ESSAY-GLOSSARY.md) defines its terms.

### Imprint

An entry in a scroll. The scroll type determines what an imprint can do. Use **task** for an imprint in a Tasks scroll and **imprint** for the general term and for shared controls in other scroll types. To **move** an imprint is to place it in another scroll within an Active quest open to the user. The source quest must also be open to them. It keeps its text and takes the new scroll's type, and the site refuses the move when the text is too long for that type. To **split** an imprint is to replace it with two or more imprints in its place. The first keeps its identity, such as its task number. The others are new. [Scroll types use case](../apps/web/use-cases/lists.md#use_case_list_types) and [Split use case](../apps/web/use-cases/lists.md#use_case_split_list_item)

### Task

An imprint in a task scroll: a piece of work the user has committed to. To **check off** a task is to mark it done. To **uncheck** it is to make it open again. A task number identifies a task within its quest and stays the same when the task moves to another task scroll in the same quest. A task that moves to another quest gets the next task number there and keeps its repeat, checkmarks and streak. [Task use cases](../apps/web/use-cases/tasks.md)

### Quick note

An imprint in a quick note scroll: a thought of up to 1000 characters, on several lines if needed, that shows the date it was added. A plain imprint or a task takes one line of up to 200 characters.

### Tally

An imprint in a tally scroll: a count of something done each day, such as words written, mantras recited or books read. A tally has a **day total** on each quest day, 0 until it changes. To **increment** a tally is to add an amount to today's day total. Its **total** is the sum of all its day totals. Amounts can be fractional or negative, and show decimal places only when they aren't 0. Changing a tally earns no experience. A tally takes one line of up to 200 characters. [Tally scroll use case](../apps/web/use-cases/lists.md#use_case_tally_lists)

### Date

An imprint in a Dates scroll: one line of up to 200 characters with a calendar day, such as a deadline or a birthday. A Dates scroll shows its dates in day order, and dates on the same day in the order they were added. Each date shows a calendar leaf with its month and day of the month, and says how far off it is, such as _Today_ or _in 3 days_. Days are quest days, so a date becomes **past** when its day ends in the quest owner's time zone. A Dates scroll folds its past dates under **Past**. Two dates are the same only when they have the same text and the same day. Adding a date earns 1 experience, and changing its day earns none. A date is never called an event, which is a word for [experience](#event). [Dates scroll use case](../apps/web/use-cases/lists.md#use_case_date_lists)

### Quick Add

The panel, open from any page, that adds an imprint to a scroll of an Active quest without opening the quest. The imprint takes the scroll's type. Into a task scroll, the task can be added checked off, as checking it off does. Into a Dates scroll, a second step asks for the date's day. [Quick Add use case](../apps/web/use-cases/lists.md#use_case_quick_add)

### Add dialog

The dialog that a pinned scroll's Add opens on a quest's Overview, which adds one imprint to that scroll. It has the scroll's text rules and refuses a text the scroll already has. For a task scroll, a cadence menu beside the field chooses whether the task is one-off or repeats daily, weekly or monthly. A Dates scroll's Add opens the Add an imprint dialog instead, which also chooses the date's day. Unlike Quick Add, it adds only to its own scroll. [Open quest use case](../apps/web/use-cases/quests.md#use_case_open_quest)

### Pinned scroll

A scroll a quest shows in full under **Pinned** on its Overview, under the quest's name, in full-width rows or side-by-side pairs on a wide screen. Pins and their arrangement are shared by everyone in the quest. Under Pinned, **All scrolls** is a table of all the quest's scrolls, where each row's pin pins its scroll at the end of Pinned or unpins it. **New scroll**, under the table, opens a two-step dialog: the first step chooses the scroll's type, and the second names the scroll or sets up a Zotero Collection scroll. A quest's first scroll starts pinned; a scroll made later starts unpinned. A pinned scroll is not a pinned quest, which is Life on Quests. [Pin scrolls use case](../apps/web/use-cases/quests.md#use_case_pin_lists)

### Scroll page

The page for one of a quest's scrolls, open from its name on Overview, pinned or in All scrolls. Its **search box** narrows the scroll to the imprints that contain what the user types, and Enter adds that text as a new imprint unless the scroll already has it. On a task scroll, the search box has the same cadence menu as a task scroll's Add dialog on Overview. The gear beside the scroll's name shows its settings. An imprint’s text opens its edit dialog. The action menu has **Edit task** in a Tasks scroll and **Edit imprint** in other editable scrolls. [Quest scrolls use case](../apps/web/use-cases/lists.md#use_case_quest_lists)

## Zotero scrolls

See the [Zotero use cases](../apps/web/use-cases/zotero.md) for workflows.

### Zotero connection

Permission a user grants Project Buddy through [Zotero's OAuth authorization flow](https://www.zotero.org/support/dev/web_api/v3/oauth). The quest owner chooses **Connect Zotero** in the New scroll dialog, after choosing Zotero Collection as the type, and approves access in Zotero. Each Project Buddy account has at most one Zotero connection, and Project Buddy keeps its credentials on the server. The connection lets Project Buddy read collections, their references and the references' notes, and asks for permission to change the library, so that **Sync** can send notes and checkmarks.

### Zotero Collection scroll

A scroll linked to one collection from the connected Zotero account. The quest owner chooses the collection from their personal library when they set up the scroll, and chooses **Create and sync** to import it. Each imported reference is a read-only imprint displayed as a Modern Language Association (MLA) Works Cited entry. The scroll's search box and its Filter menu narrow the references: the menu can hide checked references, show only the ones with notes, or show the unchecked ones and the ones with notes, for the person viewing the page alone. [Filter references use case](../apps/web/use-cases/zotero.md#use_case_filter_zotero_references) The references start in Works Cited order, and the quest owner and quest members can reorder them; everyone in the quest shares the order, which stays in Project Buddy. They can also [bury](#buried) references they are done with for now. The scroll takes no new imprints and stays out of Quick Add and moves. Zotero supplies the reference text and determines which references belong to the scroll.

### Buried

The section under a Zotero Collection scroll that holds the references someone in the quest has set aside with **Bury**, like a task scroll's **Done**. A buried reference leaves the scroll's count on the Scroll page and Overview. It keeps its place in the scroll's order, so **Unbury** puts it back there. Burials are shared with the quest and stay in Project Buddy: Zotero never sees them. [Bury a reference use case](../apps/web/use-cases/zotero.md#use_case_bury_zotero_reference)

### Zotero sync

An import or refresh that the quest owner starts. **Sync** on the Scroll page imports additions, updates references, and removes entries that have left the collection. Until someone reorders the scroll, it puts the references in Works Cited order; after that, it keeps their order and adds new references at the end. It also sends waiting notes to Zotero and reads the references' notes. For a checkable Zotero Collection scroll, it also sends waiting checkmark changes to Zotero and reads which references have the checkmark tag. The Scroll page shows the last successful sync time.

### Checkmark tag

The Zotero tag the quest owner specifies when they make a Zotero Collection scroll **Checkable**. A synced reference is checked when it has that tag and unchecked when it lacks it. The quest owner and quest members can check or uncheck references. They share the resulting changes, which wait until the quest owner's next **Sync** sends them as tag additions or removals. The tag belongs to the Zotero item and follows it across collections. Checking a reference earns no task experience.

### Reference note

A Zotero child note on a reference in a Zotero Collection scroll. The Scroll page shows it beside its Works Cited entry, keyed by a small roman numeral. The quest owner and quest members can add notes and edit plain ones; each waits until the quest owner's next **Sync** sends it to Zotero. [Note a reference use case](../apps/web/use-cases/zotero.md#use_case_note_zotero_reference)

## Days and streaks

### Quest day

A day in a quest, from one midnight to the next in the quest owner's time zone. Everyone in the quest shares the owner's days. A quest's weeks start on Monday and its months on the 1st, each at that midnight. Nothing runs at midnight: each read of a task works out whether it is still checked off in its current day, week or month. [Recurring task use case](../apps/web/use-cases/tasks.md#use_case_recurring_tasks)

### Time zone

The time zone whose midnight starts a new quest day in each quest the user owns. The user chooses it on sign-up, starting at the browser's own, and can change it in Settings. An account made before time zones has UTC. [Set time zone use case](../apps/web/use-cases/accounts.md#use_case_set_time_zone)

### Recurring task

A task marked to do again in every period of its **cadence**: daily, weekly or monthly, in any quest. When its next period starts (the next midnight, Monday or 1st of the month) it reads as unchecked again if it is checked off, keeping its task number and place in its scroll. A **one-off task** stays checked off. [Recurring task use case](../apps/web/use-cases/tasks.md#use_case_recurring_tasks)

### Streak

A run of consecutive periods of a recurring task's cadence (days, weeks or months) in each of which someone checked it off. A period without a check-off breaks the run. [Daily streak use case](../apps/web/use-cases/tasks.md#use_case_daily_streaks)

### Home

The signed-in landing page at the site's root, above Quests, the Timer and the [Badlands](#badlands) in the breadcrumbs. It links to those places, then shows the user's health and experience as two bars. During a solo Badlands [fight](#fight), its Fight card follows the bars. Then **Dailies**, **Weeklies** and **Monthlies** always show, each with the recurring tasks of its cadence in the Active quests open to them. Each grid covers the last seven periods of its cadence. The user can check off tasks in those periods, including before the task was added. Each can add a recurring task of its cadence to a chosen task scroll. **Coming Up** follows with every date of today or later in those quests, in day order, each with its quest's name. It can add a date to a chosen Dates scroll, asking for its day as Quick Add does. [Home streaks use case](../apps/web/use-cases/home.md#use_case_home_streaks), [Home dates use case](../apps/web/use-cases/home.md#use_case_home_dates), [Home add date use case](../apps/web/use-cases/home.md#use_case_home_add_date)

## Accounts and personal progress

### Account

A user's identity and saved data, tied to their email address. Public sign-up creates the account when the user confirms their verification link and supplies a name. An **invited account** is set aside when a quest invitation goes to an address without an account. Its user supplies a name when completing sign-up. [Account use cases](../apps/web/use-cases/accounts.md) and [invitation acceptance](../apps/web/use-cases/quest-members.md#use_case_join_quest_by_link)

### Session

The signed-in state established when a user confirms an emailed link. Signing out ends the current browser's session. Signing out everywhere ends the account's sessions across browsers and devices. [Account use cases](../apps/web/use-cases/accounts.md)

### Event

A tracked action that earns experience: adding an imprint, checking off a task, completing a quest, [writing](ESSAY-GLOSSARY.md#writing-experience) a hundred words of an essay in a day, or [Slaying](#slaying). An event belongs to the user who performed it, including in a shared quest. Unchecking a task or restoring a completed quest takes its event back. [Experience use case](../apps/web/use-cases/experience.md#use_case_experience)

### Experience

The weighted sum of a user's events. Adding an imprint earns 1 experience. Checking off a task earns 3, and completing a quest earns 9. Each Writing event earns 1 experience. Slaying earns the monster's hit points in experience. Midnight's uncheck of a recurring task preserves experience.

### Circle

The user's level determined by experience. Progress starts at Circle 1, titled Initiate. The **experience ring** shows progress from the current circle's threshold toward the next one. [Experience use case](../apps/web/use-cases/experience.md#use_case_experience)

### Health

A user's standing from 0 to 100. It starts full. Damage in a fight lowers it. Recurring check-offs can heal it. Healing at full health is lost. Reaching 0 takes the user out of their fight. A fight ends in defeat when no fighters remain and at least one was defeated. Each read replays health in order from what happened. Nothing runs at midnight. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Damage

What a [monster](#monster) costs the user when a recurring task's period ends unchecked during their fight. Each missed period costs the monster's attack power at the midnight that ends it in the quest owner's time zone. A fighter takes damage only for periods that end during their time in the fight. A check-off in that period, even when made late, takes back the damage while the fight's result can still change. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Healing

A recurring check-off restores 3 health, up to 100, to the quest owner and members at the time of the check-off. Unchecking the task takes back the healing from everyone who received it and the experience from whoever checked it off. [Health use case](../apps/web/use-cases/health.md#use_case_health)

### Activity Log

The page under Home that lists each event and attack since the user's health began. It shows the health and experience changes, starts and results of fights, check-offs that hit a monster, and each day's starting and ending totals. Its days use the user's time zone. Tonight shows damage still at stake for tasks in a fight at their next midnight. [Activity Log use case](../apps/web/use-cases/health.md#use_case_activity_log)

## Monsters and fights

### Badlands

The page where the user chooses a monster for a solo fight. It shows unlocked and locked cards in one grid. Unlocked cards display the monster's artwork, stat sheet and Bestiary count. A locked card shows its unlock circle. When the scope has no work that can hit a monster, its Fight button gives the reason. When the user can't fight, it says why and links to where they can change that. During a solo fight, it links to the Fight card on Home. [Badlands fight use case](../apps/web/use-cases/fights.md#use_case_badlands_fight)

### Monster

A creature with a name, artwork and a stat sheet. The Skeleton unlocks at Circle 1. The Ghoul, Draugr, Revenant, Wraith and Lich unlock at five-circle intervals.

### Stat sheet

A monster's weakness, attacks and hit points.

### Damage kind

The work that can hit a monster. Recurring check-offs, one-off check-offs and saved essay words each count separately.

### Immunity

A monster takes damage only from its weakness. It is immune to the other kinds of damage.

### Bite

The fixed health a monster takes at the fighter's midnight, regardless of their work that day.

### Word shortfall

How far a fighter's saved essay words in scope fall short of a monster's daily goal. The monster takes 1 health per 50 missing words, rounded up. Meeting the goal avoids the attack.

### Badge

A decorative drawing in the corner of a monster's medallion or Fight card portrait.

### Fight

An encounter with one monster. Current fights are solo Badlands fights. Starting a fight needs work in scope that can hit that monster. The stat sheet determines how the fighter and monster deal damage. The fight ends when the monster is slain, the user flees or is defeated, or an earlier timed fight reaches its deadline. Historical quest fights remain in saved outcomes and are still readable in the Activity Log and Bestiary.

### Fight deadline

The moment a historical timed [Fight](#fight) expires if the monster is still standing. Its duration starts when the fight starts and uses 24-hour days. When time runs out, the monster escapes and the historical fighters leave the fight. [Timed fights](../apps/web/use-cases/fights.md#timed-fights)

### Fight result

How the user's latest fight ended: **Slain**, **Defeated**, **Fled** or **Escaped**. The Fight card shows it in the monster's place with a sentence about how it ended, the experience and health it changed and the next thing the user can do. A quest's Fight card shows the quest fight's result and, when the user left it early, their own outcome. It comes from the same events as the Activity Log, so unchecking a task can change it. [Slay a monster use case](../apps/web/use-cases/fights.md#use_case_slay_monster)

### Fighter

The user in a fight. They take damage, deal hits and earn its Slaying.

### Attack power

The amount of health a monster takes per missed recurring task or per bite.

### Hit points

How much damage a monster can take before it is slain. The Fight card shows the amount left out of the monster's fixed total. If only words hit it, the meter shows words.

### Hit

Damage to a monster from the user's check-off or saved essay words in scope during their solo fight. Against the current monster roster, work that matches the monster's weakness deals 2 damage per check-off or per 100 words. Replay keeps fractional damage and takes back hits from unchecked tasks.

### Slaying

The event when a hit brings the monster to 0 hit points. In a solo fight, the user earns experience equal to the monster's total hit points and records one slaying in their Bestiary. Historical shared slayings remain recorded for each eligible fighter. [Slay a monster use case](../apps/web/use-cases/fights.md#use_case_slay_monster)

### Bestiary

The private Profile card that shows how many times the user has slain each monster, including slayings earned in shared fights. It shows when and where each monster was last slain and its [Mastery](#mastery) meter if the user has unlocked or slain it. Taking back a slaying removes it from the Bestiary. [Bestiary use case](../apps/web/use-cases/profile.md#use_case_bestiary)

### Mastery

Slaying one monster 10 times masters it. The [Bestiary](#bestiary) shows progress toward mastery in a meter for that monster. Further slayings still count toward the slaying total.

### Defeated

The result when damage brings the user to 0 health during a fight. The user leaves the fight and must heal before starting another. [Defeat use case](../apps/web/use-cases/fights.md#use_case_defeated)

### Flee

The action that takes the user out of their fight. Undo takes back Flee while the solo fight can still be restored. [Flee use case](../apps/web/use-cases/fights.md#use_case_flee)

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
