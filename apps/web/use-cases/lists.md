# Lists

The conventions for these cases are in [the index](README.md#conventions). A list is a named, ordered collection of list items in a quest. An ordinary list has one type, such as plain, task, quick note, tally or date. Each list item takes its list’s type. Every new quest has a Tasks list, a task list, and an Ideas list, a plain list. Life has a Dates list after them too.

## use_case_quest_lists

The user keeps a list's list items by hand.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest).
- **Steps:**
  - The user opens one of the quest's lists from Overview.
  - They search the list, add a list item, edit one, reorder them, move one to another list, or remove one.
- **Outcome:** the list's page, in the same frame as Overview, starts with the list's name and size, a candle for a rite and a gear that opens the List settings dialog. Under them, a search box named for the list, such as "Search or add a task to Tasks", narrows the list to the list items that contain its text and marks the match in each. Enter adds the text as a new list item, unless a list item with the same text is already there; then the box says so and adds nothing. Escape empties the box. On a task list, the cadence menu beside Add chooses whether the next task is one-off or repeats daily, weekly or monthly. The list lists its list items in their saved order, named for the list's type, such as "Remove task". On the List page and Overview, the list item's text opens its list item page in a new tab. The link shows a count when the item has notes. **Edit** in the action menu opens the editor. Enter, Save or choosing another control saves and closes an inline edit. Escape or Cancel discards the draft. When a text edit fails to save, the editor says the text could not be saved and keeps the draft. Drag a handle to reorder list items, or focus it and use the arrow keys; the handles stay in view, and go while a search narrows the list. The list’s name ends the breadcrumbs with a rename pencil, and the quest’s name links back to Overview. The quest’s rename pencil stays on Overview. On phones, Home is hidden. The action menu starts with **Edit**, named for the list’s item, and opens the inline editor or **Change date**. The menu also offers **Split**, any repeat choices, **Move…** and **Remove**. A checked-off task can be edited from its menu and has no **Split**. Read-only references have no **Edit**. A moved list item keeps its text and notes and takes the destination list's type, as `use_case_list_types` describes. A refused change keeps the list as it was and shows the reason. Everyone in the quest shares its lists; other users cannot read or change them. These controls make no model request.
- **Move:** **Move task…**, for example, opens a dialog that quotes the task. **Quest** starts on this quest and lists the Active quests open to the user. **List** starts on the first available list and leaves out the source list. The dialog says what happens to the task number. The move puts the list item at the end of the chosen list. The notice names the list, offers **Undo**, and links to a list in another quest. **Cancel** or Escape makes no change. A task moving between task lists in different quests gets the next task number and keeps its repeat, checkmarks and streak. **Undo** restores its original task number.
- **Next:**
  - `use_case_list_item_page`: open a list item and use its controls.
  - `use_case_split_list_item`: break a list item into smaller ones.
  - `use_case_list_types`: change a list's type.
  - `use_case_move_list`: move a list to another quest.
  - [`use_case_change_tasks`](tasks.md#use_case_change_tasks): check off tasks.
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): fill a list by sending messages.

## use_case_list_item_page

The user opens and works with one list item.

- **Prerequisites:** A list item in a plain list, task list, quick note list, tally list or Dates list.
- **Steps:** On the List page or Overview, follow the link in the list item's text.
- **Outcome:** The list item page opens in a new tab in the quest frame. It links back to the current list. The list item keeps its controls, such as a task's checkbox and number, a tally's card or a date's leaf. **Edit** opens the shared inline editor, with the list item's length rules.
- **Changes:** **Move…** moves the list item and updates its address and the link back. **Split** stays on the first part's page. **Remove** returns to the List page and offers **Undo** there. Undo restores the item with its notes.
- **Shared links:** The page survives a reload. A missing list item or one in a quest closed to the user shows the not-found page. A link from before a move within the same quest opens the list item's current address.

## use_case_note_list_item

The user reads and changes notes on a list item.

- **Prerequisites:** `use_case_list_item_page`.
- **Steps:**
  - Choose **Add a note** under the list item and its notes.
  - Write plain text, one paragraph per line, and choose **Save note**.
- **Outcome:** The page lists notes oldest first. Each shows the author when known, and when they wrote it or when it was last edited. Each note has **Edit** and **Remove**. **Undo** brings a removed note back. The List page and Overview show the number of notes on the item.
- **Drafts:** **Cancel** or Escape closes the field without saving. The field keeps a refused draft. A note holds 1 to 4000 characters.
- **Changes:** Notes follow their item when it moves or its list changes type. After a split, the notes stay on the first part. Removing the item removes its notes, and Undo restores them.
- **Sharing:** The quest owner and members can read, add, edit and remove notes. Notes earn no experience and make no model request.

## use_case_set_up_list

The user adds a list to a quest and sets it up.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest).
- **Steps:**
  - The user chooses New list under All lists on Overview.
  - In the dialog's first step, Kind, they choose the list's type: Tasks, Items, Notes, Tallies or Dates. Tasks is chosen at first.
  - They choose **Next**.
  - In the second step, Details, they name the list and choose **Create list**.
  - Optional: later, they open the List settings dialog with the gear on its page and change the list's name, type or quest.
  - Optional: later, they rename the list with the pencil beside its name in the breadcrumbs.
- **Name conflicts:** when another list in the quest already uses the name, the site refuses to create or rename the list and keeps the typed name in the form. It ignores case and surrounding spaces and shows the quest and the existing list's name, such as “Life already has a list named Tasks.” Lists in different quests can share a name.
- **Rename:** the pencil opens a dialog with the list's name in a field. **Save name** saves it, closes the dialog, returns focus to the pencil and says the name was saved. **Cancel name edit** or Escape closes it with no change. The rename follows the same rules as List settings, including name conflicts, and a refused name keeps the dialog open with the reason. A Zotero Collection list has no pencil.
- **Settings:** the List settings dialog holds the list's name, type and quest, then **Save list**. Saving closes the dialog, returns focus to the gear and says the list was saved. A refused save keeps the dialog open with the draft and the reason. Escape or the close button closes it with no change.
- **Outcome:** the dialog closes, the page says which list was made under All lists, and the new list appears in All lists on Overview, after the quest's other lists, unpinned unless it is the quest's first list. It can be chosen for a performance. Each type in the dialog says what its list holds. Marks at the top of the dialog show which of its two steps is open, and the second step's title names the chosen type, such as "New Tallies list". **Back** returns to the first step with the type still chosen. Escape, the close button or a click outside the dialog closes it with no new list. Its pages, menus, feedback and the site's messages during a performance name its items for its type. A name that is empty, longer than one line or too long is refused with the reason, and the dialog keeps the draft. Everyone in the quest sees the same list.
- **Next:**
  - `use_case_date_lists`: keep the days of deadlines and birthdays in a Dates list.
  - [`use_case_connect_zotero`](zotero.md#use_case_connect_zotero): make a Zotero Collection list, the dialog's sixth type, instead.
  - [`use_case_create_essay`](essays.md#use_case_create_essay): make an Essay, the dialog's seventh type, instead.

## use_case_split_list_item

The user breaks a list item that is too big into smaller ones, such as a task that is really three tasks.

- **Prerequisites:** `use_case_quest_lists`, with a list item in a list.
- **Steps:**
  - The user chooses Split in the list item's action menu.
  - They write the first part in the first field and the second part in the second.
  - Optional: they add more parts, such as with Add another task, and write in them.
  - They choose to split the list item into that many list items.
- **Outcome:** a dialog shows the list item's text and two empty, numbered fields, with the cursor in the first. Each add adds a numbered field, up to 20 in all, and moves the cursor to it. Beyond two, each part has a button to remove it. Pasting several lines into a one-line field makes a part of each line. The submit button names the number of list items the split makes. A part that is empty or too long for the list's type is refused with the reason, the cursor moves to it, and the dialog keeps every part. A saved split puts the parts in the list item's place, in order, and the site says how many list items it made. The first part keeps the list item's place, task number, tally counts and notes. Each other part is a new list item: a new task takes the next task number and repeats as the split task did, and a new tally starts with no counts. Each new part earns the experience of adding a list item. Undo puts the list item back as it was and removes the other parts, unless one of them has changed since. Escape, Cancel, the close button or a click outside the dialog closes it with no change. A checked-off task can't be split. Everyone in the quest sees the split; other users cannot split the quest's list items.
- **Next:**
  - [`use_case_change_tasks`](tasks.md#use_case_change_tasks): check off the new tasks one at a time.

## use_case_list_types

The user changes a list's type, or moves a list item to a list of another type.

- **Prerequisites:** `use_case_quest_lists`, with a list item in a list.
- **Steps:**
  - The user opens the list's settings, chooses another type and saves.
  - Or the user opens **Move**, chooses a list of another type and confirms. When the destination is a Dates list and the list item is not already a date, the day dialog opens next.
- **Outcome:** every list item in the list, or the moved list item, takes the new type and keeps its text, place and notes. A task has a square check-off control and a task number, and counts toward the quest's next task. A quick note shows the date it was added. A tally shows its counts, as `use_case_tally_lists` describes, and gets them back on becoming a tally again. A date shows its leaf and when it is, as `use_case_date_lists` describes. A list changed to Dates gives every list item today's quest day, and a list item moved into a Dates list changes only after the user saves its day in the second dialog. A date moved from one Dates list to another keeps its day and moves at once, with no day dialog. That dialog starts on the destination quest’s today. **Cancel** moves nothing. A date that leaves Dates drops its day. A plain list item shows only its text. A checked-off task that stops being a task takes back its experience, as unchecking does. A plain list item, task, tally or date holds one line of 1 to 200 characters; a quick note holds 1 to 1000 characters across lines. When any list item is too long for the new type, the site refuses the change, says why and changes nothing.

## use_case_move_list

The user moves a list with all its list items to another quest.

- **Prerequisites:** Both quests are open to the user. The destination quest is Active. The list is an item list. A performance using the list has ended.
- **Steps:**
  - On the list page, the user opens **List settings**.
  - They choose the destination in **Quest**, after **Type**. The notice names both quests and says how many list items go with the list.
  - They choose **Save list**.
- **Name conflicts:** when the destination quest already has a list with the list’s name, the site refuses the move and changes nothing, such as “Learn Portuguese already has a list named Tasks.” The user can rename the list in the same form.
- **Outcome:** The list and its list items move to the end of the destination quest’s lists. The site opens the list there. The destination quest’s members can see it. The source quest’s members need access to the destination to see it. Tasks get the next task numbers in list order and keep their repeats, checkmarks and streaks. The **Quest** field is unavailable for Zotero Collection lists and Essays.

## use_case_tally_lists

The user counts something every day, such as words written, mantras recited or books read.

- **Prerequisites:** `use_case_set_up_list`, with a list of the type Tallies.
- **Steps:**
  - They add a tally to the list, named for what it counts.
  - They choose Increment on its card, enter an amount and add it.
  - They choose Edit today, enter today's new day total and save it.
- **Outcome:** each tally is a card: its name, its day total for today in large type, a bar for each of its last seven quest days by the size of that day's total, and its total over every day. Increment adds the amount to today's day total; Edit today replaces it. The card follows at once, before the server replies; if the server refuses the change, the card goes back, the field opens again with the amount, and the page says why. Both take any number with up to 12 digits before the decimal point and 6 after, fractional or negative; anything else is refused with the reason, and the field keeps it. Numbers show decimal places only when they aren't 0, so 2.50 shows as 2.5 and 3.0 as 3. A below-zero day's bar has the danger color. Escape or Cancel closes the field without saving. The tally's name opens its list item page. The card's menu offers **Edit tally**, **Split tally**, **Move tally…** and **Remove tally**. A removed tally that is restored by Undo has its counts again. Changing a tally earns no experience; adding one earns the experience of adding a list item. Everyone in the quest shares its tallies, with days in the owner's time zone; other users cannot read or change them.

## use_case_date_lists

The user keeps the days of things coming up, such as deadlines, meetings and birthdays, in a Dates list.

- **Prerequisites:** `use_case_set_up_list`, with a list of the type Dates.
- **Steps:**
  - On the list's page, they type a date's text in the search box and choose Add or press Enter.
  - In the Add a date dialog, they choose the date's day in the calendar and choose **Add date**.
  - Optional: they choose a date's leaf, choose another day and choose **Save**.
- **Outcome:** each list item is a date: one line of 1 to 200 characters with a day. The list shows its dates in day order, and dates on the same day in the order they were added; it has no reorder handles. Beside each date's text is a calendar leaf with its month over its day of the month, and under the text is when it is: "Today", the weekday and "in N days" this week and the next, "in N weeks" or "in N months" further off, with the year first when it isn't this year. A date on today is highlighted and its text is bold. Past dates, those before today's quest day, sit muted under a closed **Past** fold at the top of the list, with their count, oldest first, and each says how many days ago it was; the search narrows the fold too. A screen reader can identify the fold by its Past label and count.
  - The Add a date dialog, titled "Add a date to" and the list's name, holds the box's text in its Text field and a calendar that starts on Monday, with today chosen, marked and in focus. The arrow keys move a day or a week, Page Up and Page Down a month, and Enter or Space chooses the day in focus; the month buttons turn the calendar a month. Under the calendar, the chosen day shows on a leaf and in words. A screen reader hears each day's full date, and whether it is today or chosen. The dialog moves neither the page nor its scroll position, and fits a 320 px screen.
  - **Add date** closes the dialog, empties the search box and focuses it, and highlights the new date in its place. The page names the date's day and offers Undo. A date added before today opens the Past fold to show it. A date with the same text and the same day as another is refused; the dialog stays open and says why. Escape, Cancel, the close button or a click outside closes the dialog, adds nothing and keeps the box's text.
  - A date's leaf opens the Change date dialog, which saves its new day with **Save**. The date's text opens its list item page. **Edit date** in the list opens **Change date**. Adding a date earns the experience of adding a list item; changing its day earns none. A split date's new dates keep its day. Days follow the quest owner's time zone, so a date becomes past when its day ends there. Everyone in the quest shares its dates; other users cannot read or change them. These controls make no model request.
- **Next:**
  - [`use_case_home_dates`](home.md#use_case_home_dates): see every date coming up on Home.
  - [`use_case_home_add_date`](home.md#use_case_home_add_date): add a date from Home without opening its quest.
  - `use_case_quick_add`: add a date from any page.
  - [`use_case_send_message`](performances.md#use_case_send_message): add dates by sending messages.

## use_case_quick_add

The user adds a short thought to a quest from the site panel.

- **Prerequisites:** [`use_case_life`](quests.md#use_case_life) or another Active quest open to the signed-in user, their own or one they are a member of.
- **Steps:**
  - They open the site panel and choose Quick Add. On a phone the panel closes; docked beside the page on a wide screen, it stays open. The Quick Add dialog opens.
  - They choose the quest and one of its lists, write the text and choose Add.
  - Into a task list, they can choose **Add it checked off** for a task already done.
  - Into a Dates list, Quick Add moves to its second step, Date. They choose the date's day in its calendar and choose **Add date**, or choose **Back** to change the text.
- **Outcome:** the dialog offers their Active quests, newest first. On a quest's page that quest is chosen; elsewhere the newest is. Type in the quest or list field to find a choice by name. List choices show their type. With no Active quest, the dialog says so and links to Quests. The text becomes a list item at the top of the chosen list, with the list's type. A task added checked off is checked off as checking it off in its list does: it counts as checked off today, earns Checking off as well as Adding, leaves the quest's open tasks, and its list's Undo unchecks it. Only a task list offers the choice, which stays as it was for the next text. The Date step shows the text, a calendar with the quest's today chosen and in focus, and the chosen day on a leaf and in words, inside the same dialog; **Back** returns to the text with the text kept. Saving clears the text at once, before the server replies, keeps the quest and list chosen and says where the text went, and whether it was checked off, beside Add, without moving the dialog or its controls. Focus moves to the text field when they choose Add. If the server refuses the save, the dialog says why and restores the submitted text if the field is empty. If the user has started another draft, that draft stays. Quick Add takes 1 to 1000 characters once trimmed, and a plain, task or Dates list takes one line of up to 200; empty or longer text is refused with the reason, and the text stays. Closing the dialog returns focus to the site panel's button, or to Quick Add when the panel is docked. Another user can't add to the quest. Saving makes no model request.
