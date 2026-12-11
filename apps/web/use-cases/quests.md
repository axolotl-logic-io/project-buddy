# Quests

The conventions for these cases are in [the index](README.md#conventions).

## use_case_view_quests

The user looks over their quests to find the one they want.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - They go to Quests.
- **Outcome:** the trail band reads Quests. Unanswered invitations appear first, each with Accept and Decline ([`use_case_accept_pending_quest`](quest-members.md#use_case_accept_pending_quest)). The finder card holds the search, two browse buttons and New quest at the bottom right (`use_case_new_quest`). The page uses the available width with a small gutter on each side. Quests sits to the left of Open tasks when both sections fit without wrapping their text. Otherwise Open tasks moves below Quests. Tasks Available opens by default. It shows Active quests with open tasks and lets the user check those tasks off in place. A checked-off task leaves the scroll and the status offers Undo. All Quests shows their quests and those they belong to, of every status, including quests with no open tasks. The same compact quest rows appear in browse and search. Their own Life comes first when it matches. Each quest opens on Overview and shows its seal, open task count, activity and any status or sharing details. Completed and Abandoned quests offer Restore quest in All Quests. Opening the page creates nothing but their Life, if they have none yet, and makes no model call.
- **Next:**
  - `use_case_open_quest`: work on one of them.
  - `use_case_find_quest`: search for a quest or a task.
  - `use_case_new_quest`: start another.
  - [`use_case_storage_unavailable`](when-things-go-wrong.md#use_case_storage_unavailable): the quest list will not load.

## use_case_find_quest

The user searches for a quest or a task and checks a task off where it is found.

- **Prerequisites:** `use_case_view_quests`.
- **Steps:**
  - On Quests, they press / or choose the search, and type part of a quest's name or a task's text.
  - They check off a task in the results, or open its quest.
- **Outcome:** as they pause typing, the results update in place across both browse views. The search stays in the address as `?q=`. Quests lists the quests open to them whose names hold the search, of any status, their Life included. Tasks lists the tasks of their quests whose text holds the search, from task scrolls only, with how many are open and how many were done today. Quests sits to the left of Tasks when both sections fit without wrapping their text. Otherwise Tasks moves below Quests. Scrolls and other imprints are never searched. Matching ignores case, and the matching text is marked. Each task shows its quest, a recurring task how often it repeats and its streak, and Open leads to its quest. Its checkbox checks it off or unchecks it in place and the status offers Undo. One-off tasks checked off before today are folded under Show N tasks checked off earlier. Clear, or Escape in the search, empties it and brings back the last browse view.

## use_case_new_quest

The user starts a quest to learn, make or do something.

- **Prerequisites:** [`use_case_sign_in_by_link`](accounts.md#use_case_sign_in_by_link).
- **Steps:**
  - On Quests, they choose New quest at the bottom right of the finder. The Template step shows Starter first, already chosen, and Blank below it. Each choice shows what it starts with and which scrolls it gives the quest.
  - They choose a template and select Next. The Details step names the chosen template and asks for the quest's name and an optional Why.
  - They name the quest, optionally fill in Why, and choose Start quest.
- **Outcome:** the dialog closes and Quests stays visible while the quest is created. The trail band shows its loading indicator. The new quest's name and Overview appear together. The Why becomes the quest's starting context. The quest has no active performance and is listed first under Active on Quests.
  - Starter has Tasks, Ideas and Dates, in that order. Tasks is a task scroll with three open one-off tasks: Add a task, Add an idea and Add a date. They take task numbers 1 to 3. Ideas is an empty plain scroll and Dates is an empty Dates scroll. Tasks starts pinned.
  - Blank has no scrolls. Overview shows no pinned scrolls and no All scrolls table, only New scroll.
- **Variations:**
  - Back returns to Template and keeps the chosen template, name and Why.
  - Cancelling the dialog with Cancel, the close button, Escape or a click outside creates nothing and spends nothing.
  - The site refuses a request for an unknown template without making a quest.
  - Life gets its scrolls when it is made for the account, as described in `use_case_life`.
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
- **Steps:** Choose a quest, then open a scroll from Overview or Members from the quest panel. Use the link back to the quest to return.
- **Outcome:** Overview sits in the page's ornate frame. It shows the quest's name with its status and privacy on the same line, wrapping under it on a narrow screen. Under the name, **Pinned** shows the quest's pinned scrolls in full, in their pinned order, as `use_case_pin_lists` describes. One pinned scroll fills the width of Pinned. On a wider screen, each row holds one full-width scroll or two side by side. On a narrow screen, the scrolls stack in reading order. With none pinned, it says to pin a scroll from All scrolls, unless the quest has no scroll. A pinned scroll's heading row holds a handle, its type's glyph, its name, linked to its Scroll page, its size and a filled pin. Under its imprints, Add, named for the scroll, such as "Add task to Tasks", opens the scroll's Add dialog, with an empty field in focus. For a task scroll, a cadence menu beside the field chooses whether the task is one-off or repeats daily, weekly or monthly. Add saves the imprint and closes the dialog, and the page says it was added, with Undo, and the add earns its experience. The dialog refuses empty text, text that is too long and text the scroll already has. It gives the reason and keeps the text. Before saving, Escape, Cancel, the close button or a click outside closes the dialog. Focus then returns to Add. A Dates scroll's Add opens the Add an imprint dialog, which also chooses the date's day. An essay and a Zotero Collection scroll have no Add. A candle beside Add opens Perform a rite. The user checks off imprints in place. **Edit task** or **Edit imprint** in the action menu opens a dialog with its current text in focus. Save closes the dialog after a successful edit. Cancel closes it without saving, and focus returns to the imprint’s menu button. Dates use the Change date dialog. Imprints added on the page stay in view. Outside a Dates scroll, whose dates keep their day order, each imprint has a handle, as on its Scroll page: the user drags it to another place in the scroll, or focuses it and uses the arrow keys, and the new order is saved for everyone in the quest. A pinned scroll shows only what is still open. A task scroll shows its open one-off tasks and its recurring tasks, each recurring task with its streak, and counts the open ones. A one-off task checked off there leaves the pinned scroll at once, and its Scroll page keeps it under Done; a recurring task stays in its place, struck through until its next period. A Dates scroll shows its dates of today or later, and its Scroll page keeps the past ones. An essay shows its word count and its top topics' names. A Zotero Collection scroll shows its references, with the buried ones folded under Buried. Under Pinned, after an ornamented rule, **All scrolls** is a table of every scroll in the quest, in the scrolls' order: each row's pin, its type's glyph, its name, linked to its Scroll page, and its size, which moves under the name on a narrow screen. **New scroll**, under the table, opens a dialog that makes a scroll, as [`use_case_set_up_list`](lists.md#use_case_set_up_list) describes, and then says which scroll it made. A quest with no scroll shows only New scroll. The quest panel has Quest, Fight and Timer tabs. Quest holds Members, Complete and Abandon. The panel docks on wide screens and opens as a drawer on phones, which closes when the user follows Members. The title in the trail band opens its rename editor. While a performance is active, it shows after All scrolls and the pinned scrolls have no candle.
- **Variations:**
  - While Add or Edit saves an imprint, the dialog shows that the save is in progress, keeps the draft read-only and stays open. If the save fails, the dialog gives the reason and returns focus to the draft so the user can try again. After a successful save, the pinned scroll shows the result and offers Undo.
- **Next:**
  - `use_case_quest_panel`: see the quest's members or change its status.
  - `use_case_pin_lists`: choose which scrolls show in full.
  - [`use_case_quest_lists`](lists.md#use_case_quest_lists): change imprints and use Undo or Redo.
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): perform a rite on one of the scrolls.
- **Access:** Only the quest's owner and accepted members can open it.

## use_case_pin_lists

The user keeps the scrolls they work in most in full view on a quest's Overview, in the order they want.

- **Prerequisites:** `use_case_open_quest`.
- **Steps:**
  - In All scrolls, the user chooses a scroll's pin, named such as "Pin Quotes".
  - They drag a pinned scroll by its handle to an edge of another pinned scroll, or choose the source handle and then a placement button on the target scroll. Up and Down on the handle move the scroll one place in reading order.
  - They choose a pinned scroll's filled pin, named such as "Unpin Quotes", or the filled pin in its row in All scrolls.
- **Outcome:** pinning shows the scroll in full at the end of Pinned and fills its pin in All scrolls. A drop above or below a scroll opens a full-width row above or below its row. A drop to the left or right pairs the scrolls side by side. Each scroll in the pair is only as tall as its own contents. The drop zones extend past the scrolls’ edges. While dragging, a line marks the visible edge of the target scroll. When the target already has a neighbor, that neighbor gets its own row. A screen reader hears whether the arrangement was saved. Unpinning takes the scroll out of Pinned, empties its pin in All scrolls, and moves focus to that pin when the pinned scroll's own pin was chosen. Pinned says how many scrolls it holds, and, with none, how to pin one from All scrolls. Each change shows at once, before the server replies; a refused change puts Pinned back as it was and shows the reason. Pins and their arrangement are shared by everyone in the quest and kept after a reload. A quest's first scroll starts pinned, and a scroll made later, or moved in from another quest, starts unpinned. Pinning makes no model request and earns no experience.
- **Next:**
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): perform a rite on a pinned scroll.

## use_case_quest_panel

The user finds who is in a quest or fights its monster from beside any of its pages, and changes its status from beside the quest itself.

- **Prerequisites:** `use_case_open_quest`.
- **Steps:** Open the quest panel.
- **Outcome:** the quest panel has no heading. Its top band holds its toggle. While the quest's Timer runs, a button above the tabs shows the time left and opens the Timer tab. The **Quest**, **Fight** and **Timer** tabs share the panel's width equally. The panel opens on the tab the user last chose in this browser, or on Quest. **Quest** holds Members, which says how many are in the quest, such as "Just you. Invite others by email." or "3 in this quest", and opens the Members page. **Fight** holds the Fight card. During a quest fight it names the fighters. A fighter sees **Flee** below the monster's portrait. Other users see **Join**, with a hint and a link to flee from their current fight if they are already fighting. When the quest has no fight, that hint appears in place of **Fight a monster** for a user already fighting. After a fight ends, the card shows its result until another fight starts. When a quest fight can start, **Fight a monster** opens the Badlands for that quest. Choosing **Fight** there returns the user to the quest with its panel open on the Fight tab, showing the new fight. On the Quest tab, under Members, Complete and Abandon sit side by side, or Restore quest once the quest has ended, with what they did and Undo beneath them. These status controls show only beside the quest's own pages, such as Overview and Members; beside one of its scrolls, the panel has none. Life has no status controls. **Timer** holds the quest's Timer.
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
- **Outcome:** a user signing in or signing up without a Life gets one, named Life, with an empty Tasks scroll, Ideas scroll and Dates scroll, in that order. They never have two. They are ordinary scrolls, which the user can rename or retype, and signing in again never adds them back. On Quests, its row comes first under Active, whatever the sort, with a sun on its seal and a small pin, named Pinned, beside its name. Like any row, it shows its open tasks and how long ago something last happened in it, and the whole row opens it. Members can join Life, and any of its tasks can be made to repeat daily, weekly or monthly. It stays Active: it has no status controls, and a request to complete or abandon it is refused.
- **Next:**
  - [`use_case_recurring_tasks`](tasks.md#use_case_recurring_tasks): make tasks repeat daily, weekly or monthly.

## use_case_rename_quest

Anyone in the quest, its owner or an accepted member, changes the quest title inline on its overview.

- **Prerequisites:** signed in as the quest's owner or one of its members.
- **Steps:** choose the pencil beside the quest name, enter the name, then choose Save title or press Enter.
- **Outcome:** the trimmed title is saved and appears as the quest’s heading in the quest list. Cancel title edit or Escape discards the draft. Closing the editor returns focus to Rename. Empty names and names longer than 80 characters are refused; failures retain the draft for retry. Pending saves prevent duplicate submissions and cancellation. Everyone in the quest sees the new name. Other users, a pending invitee or removed member included, cannot rename the quest.

## use_case_tailored_quest_overviews

- **Steps:** Open an Active quest, then a Completed one.
- **Outcome:** each quest's Overview shows its scrolls' sections. A Completed or Abandoned quest's Overview says so, and its quest panel offers Restore quest.
