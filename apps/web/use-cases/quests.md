# Quests

The conventions for these cases are in [the index](README.md#conventions).

## use_case_view_quests

The user looks over their quests to find the one they want.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - They go to Quests.
- **Outcome:** the trail band reads Quests, with New quest at its right (`use_case_new_quest`). The page opens on one surface. First come any unanswered invitations, each a notice naming who invited them to which quest, with Accept and Decline ([`use_case_accept_pending_quest`](quest-members.md#use_case_accept_pending_quest)). Then come a search (`use_case_find_quest`) and their quests, their own and those they are a member of. Active, Completed and Abandoned are tabs standing on one sheet, each with its count, Active by default, as described in [quest status](quest-status.md). The sheet's head holds Shared only, which narrows every tab and its count to quests with others in them, and a sort, which orders the list by recent activity, the default, by name or by newest. Their own Life always comes first under Active, whatever the sort, with a small pin, named Pinned, beside its name (`use_case_life`); Shared only leaves it out while no one else is in it. Each row shows the first letter of the quest's name on a seal, or a sun for Life, then its name, a running rite, a Shared or Shared by tag, how long ago something last happened in it, how many of its tasks were checked off this week, from Monday in its owner's time zone, when any were, and its count of open tasks. A task checked off and unchecked again does not count, and a recurring task counts once for each day it was done. Something happens in a quest when it starts, a task is added, a message is sent in one of its rites, or the user checks off a task or completes something in it. An Active quest with nothing happening for 30 days is marked Resting. The whole row opens the quest on Overview. A Completed or Abandoned row offers Restore quest. Opening the page creates nothing but their Life, if they have none yet, and makes no model call.
- **Next:**
  - `use_case_open_quest`: work on one of them.
  - `use_case_find_quest`: search for a quest or a task.
  - `use_case_new_quest`: start another.
  - [`use_case_storage_unavailable`](when-things-go-wrong.md#use_case_storage_unavailable): the list will not load.

## use_case_find_quest

The user searches for a quest or a task and checks a task off where it is found.

- **Prerequisites:** `use_case_view_quests`.
- **Steps:**
  - On Quests, they press / or choose the search, and type part of a quest's name or a task's text.
  - They check off a task in the results, or open its quest.
- **Outcome:** as they pause typing, the quest list gives way to results, and the search is kept in the address as `?q=`. Quests lists the quests open to them whose names hold the search, of any status, their Life included. Tasks lists the tasks of their Active quests whose text holds the search, from task lists only, with how many are open and how many were done today. Lists and other list items are never searched. Matching ignores case, and the matching text is marked. Each task shows its quest, a recurring task how often it repeats and its streak, and Open leads to its quest. Its checkbox checks it off or unchecks it in place, as in the quest. One-off tasks checked off before today are folded under Show N tasks checked off earlier. Clear, or Escape in the search, empties it and brings the list back.

## use_case_new_quest

The user starts a quest to learn, make or do something.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - On Quests, they choose New quest in the trail band. The Template step shows Starter first, already chosen, and Blank below it. Each choice shows what it starts with and which lists it gives the quest.
  - They choose a template and select Next. The Details step names the chosen template and asks for the quest's name and an optional Why.
  - They name the quest, optionally fill in Why, and choose Start quest.
- **Outcome:** the dialog closes and the quest's page opens at once, before the server replies, with the quest's name at the end of the trail band. Its Overview then follows. The Why becomes the quest's starting context. The quest has no active performance and is listed first under Active on Quests.
  - Starter has Tasks, Ideas and Dates, in that order. Tasks is a task list with three open one-off tasks: Add a task, Add an idea and Add a date. They take task numbers 1 to 3. Ideas is an empty plain list and Dates is an empty Dates list. Tasks starts pinned, and the pointing hand marks Add a task as the next task.
  - Blank has no lists. Overview shows no pinned lists and no All lists table, only New list.
- **Variations:**
  - Back returns to Template and keeps the chosen template, name and Why.
  - Cancelling the dialog with Cancel, the close button, Escape or a click outside creates nothing and spends nothing.
  - The site refuses a request for an unknown template without making a quest.
  - Life gets its lists when it is made for the account, as described in `use_case_life`.
  - The page is still loading when they choose New quest: it shows as unavailable until it can open the dialog, and then opens it when chosen, so no click is lost.
  - The server refuses the quest, because storage is unavailable or for any other reason: Quests comes back with Details open and the template, name and Why kept. The dialog says why nothing was saved ([`use_case_storage_unavailable`](when-things-go-wrong.md#use_case_storage_unavailable)). No quest is made.
- **Next:**
  - `use_case_new_quest_without_name`: the name is empty.

## use_case_new_quest_without_name

The user tries to start a quest without a name.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - They start a quest whose name is empty or only spaces.
- **Outcome:** the Details step stays open with a name error and keeps the chosen template and Why. No quest is made.
- **Next:**
  - `use_case_new_quest`: name it and start it again.

## use_case_new_quest_name_too_long

The site receives a quest start request with a name longer than 80 characters.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - A malformed request supplies a name longer than 80 characters.
  - The site refuses it before creating a quest.
- **Outcome:** the request fails with a shorter-name error. No quest is made. Spaces around the name don't count, and a name of exactly 80 characters is accepted.
- **Next:**
  - `use_case_new_quest`: give it a shorter name.

## use_case_open_quest

- **Prerequisites:** `use_case_view_quests`.
- **Steps:** Choose a quest, then open a list from Overview or Members from the quest panel. Use the link back to the quest to return.
- **Outcome:** Overview sits in the page's ornate frame. It shows the quest's name with its status and privacy on the same line, wrapping under it on a narrow screen. Under the name, **Pinned** shows the quest's pinned lists in full, in their pinned order, as `use_case_pin_lists` describes: one column on a narrow screen, two on a wider one. With none pinned, it says to pin a list from All lists, unless the quest has no list. A pinned list's heading row holds a handle, its type's glyph, its name, linked to its List page, its size and a filled pin. Under its list items, Add, named for the list, such as "Add task to Tasks", opens the list's Add dialog, with an empty field in focus. For a task list, a cadence menu beside the field chooses whether the task is one-off or repeats daily, weekly or monthly. Add saves the list item and closes the dialog, and the page says it was added, with Undo, and the add earns its experience. The dialog refuses an empty or too-long text, and a text the list already has, saying why and keeping the text; a save that fails keeps the dialog open with the reason. Escape, Cancel, the close button or a click outside closes it with nothing added. Focus then returns to Add. A Dates list's Add opens the Add a date dialog, which also chooses the date's day. An essay and a Zotero Collection list have no Add. A candle beside Add opens Perform a rite. The user checks off list items in place. The Edit action in an item’s menu opens a dialog with its current text in focus. Save closes the dialog after a successful edit. Cancel closes it without saving, and focus returns to the item’s menu button. Dates use the Change date dialog. List items added on the page stay in view. Outside a Dates list, whose dates keep their day order, each list item has a handle, as on its List page: the user drags it to another place in the list, or focuses it and uses the arrow keys, and the new order is saved for everyone in the quest. A pinned list shows only what is still open. A task list shows its open one-off tasks and its recurring tasks, each recurring task with its streak, and counts the open ones. A one-off task checked off there leaves the pinned list at once, and its List page keeps it under Done; a recurring task stays in its place, struck through until its next period. The next task is marked with a pointing hand. A Dates list shows its dates of today or later, and its List page keeps the past ones. An essay shows its word count and its top topics' names. A Zotero Collection list shows its references, with the buried ones folded under Buried. Under Pinned, after an ornamented rule, **All lists** is a table of every list in the quest, in the lists' order: each row's pin, its type's glyph, its name, linked to its List page, and its size, which moves under the name on a narrow screen. **New list**, under the table, opens a dialog that makes a list, as [`use_case_set_up_list`](lists.md#use_case_set_up_list) describes, and then says which list it made. A quest with no list shows only New list. The quest panel pins the next task above its Quest, Fight and Timer tabs; Quest holds Members, Complete and Abandon. The panel docks on wide screens and opens as a drawer on phones, which closes when the user follows Members. The title in the trail band opens its rename editor. While a performance is active, it shows after All lists and the pinned lists have no candle.
- **Next:**
  - `use_case_quest_panel`: see the quest's members or change its status.
  - `use_case_pin_lists`: choose which lists show in full.
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): perform a rite on one of the lists.
- **Access:** Only the quest's owner and accepted members can open it.

## use_case_pin_lists

The user keeps the lists they work in most in full view on a quest's Overview, in the order they want.

- **Prerequisites:** `use_case_open_quest`.
- **Steps:**
  - In All lists, the user chooses a list's pin, named such as "Pin Quotes".
  - They drag a pinned list by its handle to another place in Pinned, or focus the handle and use the arrow keys.
  - They choose a pinned list's filled pin, named such as "Unpin Quotes", or the filled pin in its row in All lists.
- **Outcome:** pinning shows the list in full at the end of Pinned and fills its pin in All lists. A move puts the pinned list in its new place, and a screen reader hears whether the order was saved. Unpinning takes the list out of Pinned, empties its pin in All lists, and moves focus to that pin when the pinned list's own pin was chosen. Pinned says how many lists it holds, and, with none, how to pin one from All lists. Each change shows at once, before the server replies; a refused change puts Pinned back as it was and shows the reason. Pins and their order are shared by everyone in the quest and kept after a reload. A quest's first list starts pinned, and a list made later, or moved in from another quest, starts unpinned. Pinning makes no model request and earns no experience.
- **Next:**
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): perform a rite on a pinned list.

## use_case_quest_panel

The user finds who is in a quest or fights its monster from beside any of its pages, and changes its status from beside the quest itself.

- **Prerequisites:** `use_case_open_quest`.
- **Steps:** Open the quest panel.
- **Outcome:** the quest panel has no heading. Its top band holds its toggle. Under it, **Next task** stays pinned: it shows the quest's next task with the pointing hand and links to its task list, or says there is no open task. While the quest's Timer runs, the time left sits beside it, and choosing it opens the Timer tab. Below, folder tabs divide the rest of the panel: **Quest**, **Fight** and **Timer**, cut to equal widths. The panel opens on the tab the user last chose in this browser, or on Quest. **Quest** holds Members, which says how many are in the quest, such as "Just you. Invite others by email." or "3 in this quest", and opens the Members page. **Fight** holds the Fight card. During a quest fight it names the fighters. Each task at stake tonight links to its task list. A fighter sees **Flee**. Other users see **Join**, with a hint and a link to flee from their current fight if they are already fighting. When the quest has no fight, that hint appears in place of **Fight a monster** for a user already fighting. After a fight ends, the card shows its result until another fight starts. When a quest fight can start, **Fight a monster** opens the Badlands for that quest. Choosing **Fight** there returns the user to the quest with its panel open on the Fight tab, showing the new fight. On the Quest tab, under Members, Complete and Abandon sit side by side, or Restore quest once the quest has ended, with what they did and Undo beneath them. These status controls show only beside the quest's own pages, such as Overview and Members; beside one of its lists, the panel has none. Life has no status controls. **Timer** holds the quest's Timer.
- **Next:**
  - [`use_case_invite_to_quest`](quest-members.md#use_case_invite_to_quest): invite someone from Members.
  - [`use_case_quest_fight`](fights.md#use_case_quest_fight): fight the quest’s monster.
  - [`use_case_change_quest_status`](quest-status.md#use_case_change_quest_status): complete or abandon the quest.

## use_case_life

Every user has one Life, a quest for the things they do every day.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - They go to Quests.
  - On Quests, they open Life from its row.
- **Outcome:** a user signing in or signing up without a Life gets one, named Life, with an empty Tasks list, Ideas list and Dates list, in that order. They never have two. They are ordinary lists, which the user can rename or retype, and signing in again never adds them back. On Quests, its row comes first under Active, whatever the sort, with a sun on its seal and a small pin, named Pinned, beside its name. Like any row, it shows its open tasks and how long ago something last happened in it, and the whole row opens it. Life is otherwise like any quest: it has a next task, members can join it, and any of its tasks can be made to repeat daily, weekly or monthly. It stays Active: it has no status controls, and a request to complete or abandon it is refused.
- **Next:**
  - [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks): make tasks repeat daily, weekly or monthly.

## use_case_rename_quest

Anyone in the quest, its owner or an accepted member, changes the quest title inline on its overview.

- **Prerequisites:** signed in as the quest's owner or one of its members.
- **Steps:** choose the pencil beside the quest name, enter the name, then choose Save title or press Enter.
- **Outcome:** the trimmed title is saved and appears as the quest's heading, in its list. Cancel title edit or Escape discards the draft. Closing the editor returns focus to Rename. Empty names and names longer than 80 characters are refused; failures retain the draft for retry. Pending saves prevent duplicate submissions and cancellation. Everyone in the quest sees the new name. Other users, a pending invitee or removed member included, cannot rename the quest.

## use_case_tailored_quest_overviews

- **Steps:** Open an Active quest, then a Completed one.
- **Outcome:** each quest's Overview shows its lists' sections and marks its next task. A Completed or Abandoned quest's Overview says so, and its quest panel offers Restore quest.
