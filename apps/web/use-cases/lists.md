# Scrolls

The conventions for these cases are in [the index](README.md#conventions). A scroll is a named place in a quest for imprints, Zotero references or an essay. An ordinary scroll has one type, such as plain, task, quick note, tally or date. Each imprint takes its scroll’s type. The Starter template and Life have Tasks, Ideas and Dates scrolls. The Blank template starts without scrolls.

## use_case_quest_lists

The user keeps a scroll's imprints by hand.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest).
- **Steps:**
  - The user opens one of the quest's scrolls from Overview.
  - They search the scroll, add an imprint, edit one, reorder them, move one to another scroll, or remove one.
- **Outcome:** the scroll's page, in the same frame as Overview, starts with the scroll's name and size, a candle for a rite and a gear that opens the Scroll settings dialog. Under them, a search box named for the scroll, such as "Search or add a task to Tasks", narrows the scroll to the imprints that contain its text and marks the match in each. Enter adds the text as a new imprint, unless an imprint with the same text is already there; then the box says so and adds nothing. Escape empties the box. On a task scroll, the cadence menu beside Add chooses whether the next task is one-off or repeats daily, weekly or monthly. The page shows imprints in their saved order. Actions use **task** on a Tasks scroll and **imprint** on other editable scrolls. On the Scroll page and Overview, the imprint's text opens its imprint page in a new tab. The link shows a count when the imprint has notes. **Edit imprint** in the action menu opens the editor. Enter, Save or choosing another control saves and closes an inline edit. Escape or Cancel discards the draft. When a text edit fails to save, the editor says the text could not be saved and keeps the draft. Drag a handle to reorder imprints, or focus it and use the arrow keys; the handles stay in view, and go while a search narrows the scroll. The scroll’s name ends the breadcrumbs with a rename pencil, and the quest’s name links back to Overview. The quest’s rename pencil stays on Overview. On phones, Home is hidden. The action menu starts with **Edit imprint** and opens the inline editor or **Change date**. The menu also offers **Split imprint**, any repeat choices, **Move imprint…** and **Remove imprint**. A checked-off task can be edited from its menu and has no **Split**. Read-only references have no **Edit**. A moved imprint keeps its text and notes and takes the destination scroll's type, as `use_case_list_types` describes. A refused change keeps the scroll as it was and shows the reason. Everyone in the quest shares its scrolls; other users cannot read or change them. These controls make no model request.
- **Move:** **Move imprint…** opens a dialog that quotes the imprint. **Quest** starts on this quest and lists the Active quests open to the user. **Scroll** starts on the first available scroll and leaves out the source scroll. The dialog says what happens to the task number. The move puts the imprint at the end of the chosen scroll. The notice names the scroll, offers **Undo**, and links to a scroll in another quest. **Cancel** or Escape makes no change. A task moving between task scrolls in different quests gets the next task number and keeps its repeat, checkmarks and streak. **Undo** restores its original task number.
- **Undo and Redo:** After Undo, the same notice offers **Redo** to reapply the imprint change. Redo keeps the imprint’s identity and the original check-off credit. The notice offers Undo again after Redo. A newer change in an affected scroll makes the earlier Redo unavailable.
- **Next:**
  - `use_case_list_item_page`: open an imprint and use its controls.
  - `use_case_split_list_item`: break an imprint into smaller ones.
  - `use_case_list_types`: change a scroll's type.
  - `use_case_move_list`: move a scroll to another quest.
  - [`use_case_change_tasks`](tasks.md#use_case_change_tasks): check off tasks.
  - [`use_case_perform_rite`](performances.md#use_case_perform_rite): fill a scroll by sending messages.

## use_case_list_item_page

The user opens and works with one imprint.

- **Prerequisites:** An imprint in a plain scroll, task scroll, quick note scroll, tally scroll or Dates scroll.
- **Steps:** On the Scroll page or Overview, follow the link in the imprint's text.
- **Outcome:** The imprint page opens in a new tab in the quest frame. It links back to the current scroll. The imprint keeps its controls, such as a task's checkbox and number, a tally's card or a date's leaf. **Edit imprint** opens the shared inline editor, with the imprint's length rules.
- **Changes:** **Move imprint…** moves the imprint and updates its address and the link back. **Split imprint** stays on the first part's page. **Remove imprint** returns to the Scroll page and offers **Undo** there. Undo restores the imprint with its notes.
- **Shared links:** The page survives a reload. A missing imprint or one in a quest closed to the user shows the not-found page. A link from before a move within the same quest opens the imprint's current address.

## use_case_note_list_item

The user reads and changes notes on an imprint.

- **Prerequisites:** `use_case_list_item_page`.
- **Steps:**
  - Choose **Add a note** under the imprint and its notes.
  - Write plain text, one paragraph per line, and choose **Save note**.
- **Outcome:** The page shows notes oldest first. Each shows the author when known, and when they wrote it or when it was last edited. Each note has **Edit** and **Remove**. **Undo** brings a removed note back. The Scroll page and Overview show the number of notes on the imprint.
- **Drafts:** **Cancel** or Escape closes the field without saving. The field keeps a refused draft. A note holds 1 to 4000 characters.
- **Changes:** Notes follow their imprint when it moves or its scroll changes type. After a split, the notes stay on the first part. Removing the imprint removes its notes, and Undo restores them.
- **Sharing:** The quest owner and members can read, add, edit and remove notes. Notes earn no experience and make no model request.

## use_case_set_up_list

The user adds a scroll to a quest and sets it up.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest).
- **Steps:**
  - The user chooses New scroll under All scrolls on Overview.
  - In the dialog's first step, Kind, they choose the scroll's type: Tasks, Plain, Notes, Tallies, Dates, Zotero Collection or Essay. Tasks is chosen at first.
  - They choose **Next**.
  - In the second step, Details, they name the scroll and choose **Create scroll**.
  - Optional: later, they open the Scroll settings dialog with the gear on its page and change the scroll's name, type or quest.
  - Optional: later, they rename the scroll with the pencil beside its name in the breadcrumbs.
- **Name conflicts:** when another scroll in the quest already uses the name, the site refuses to create or rename the scroll and keeps the typed name in the form. It ignores case and surrounding spaces and shows the quest and the existing scroll's name, such as “Life already has a scroll named Tasks.” Scrolls in different quests can share a name.
- **Rename:** the pencil opens a dialog with the scroll's name in a field. **Save name** saves it, closes the dialog, returns focus to the pencil and says the name was saved. **Cancel name edit** or Escape closes it with no change. The rename follows the same rules as Scroll settings, including name conflicts, and a refused name keeps the dialog open with the reason. A Zotero Collection scroll has no pencil.
- **Settings:** the Scroll settings dialog holds the scroll's name, type and quest, then **Save scroll**. Saving closes the dialog, returns focus to the gear and says the scroll was saved. A refused save keeps the dialog open with the draft and the reason. Escape or the close button closes it with no change.
- **Outcome:** the dialog closes, the page says which scroll was made under All scrolls, and the new scroll appears in All scrolls on Overview, after the quest's other scrolls, unpinned unless it is the quest's first scroll. It can be chosen for a performance. Each type in the dialog says what its scroll holds. Marks at the top of the dialog show which of its two steps is open, and the second step's title names the chosen type, such as "New scroll · Tallies". **Back** returns to the first step with the type still chosen. Escape, the close button or a click outside the dialog closes it with no new scroll. Shared actions and feedback use **task** in a Tasks scroll and **imprint** in other editable scrolls. A name that is empty, longer than one line or too long is refused with the reason, and the dialog keeps the draft. Everyone in the quest sees the same scroll.
- **Next:**
  - `use_case_date_lists`: keep the days of deadlines and birthdays in a Dates scroll.
  - [`use_case_connect_zotero`](zotero.md#use_case_connect_zotero): make a Zotero Collection scroll, the dialog's sixth type, instead.
  - [`use_case_create_essay`](essays.md#use_case_create_essay): make an Essay, the dialog's seventh type, instead.

## use_case_split_list_item

The user breaks an imprint that is too big into smaller ones, such as a task that is really three tasks.

- **Prerequisites:** `use_case_quest_lists`, with an imprint in a scroll.
- **Steps:**
  - The user chooses **Split imprint** in the imprint's action menu.
  - They write the first part in the first field and the second part in the second.
  - Optional: they add more parts, such as with Add another imprint, and write in them.
  - They choose to split the imprint into that many imprints.
- **Outcome:** a dialog shows the imprint's text and two empty, numbered fields, with the cursor in the first. Each add adds a numbered field, up to 20 in all, and moves the cursor to it. Beyond two, each part has a button to remove it. Pasting several lines into a one-line field makes a part of each line. The submit button names the number of imprints the split makes. Splitting a task uses labels such as **Split task** and **Split into 2 tasks**. A part that is empty or too long for the scroll's type is refused with the reason, the cursor moves to it, and the dialog keeps every part. A saved split puts the parts in the imprint's place, in order, and the site says how many imprints it made. The first part keeps the imprint's place, task number, tally counts and notes. Each other part is a new imprint: a new task takes the next task number and repeats as the split task did, and a new tally starts with no counts. Each new part earns the experience of adding an imprint. Undo puts the imprint back as it was and removes the other parts, unless one of them has changed since. Escape, Cancel, the close button or a click outside the dialog closes it with no change. A checked-off task can't be split. Everyone in the quest sees the split; other users cannot split the quest's imprints.
- **Next:**
  - [`use_case_change_tasks`](tasks.md#use_case_change_tasks): check off the new tasks one at a time.

## use_case_list_types

The user changes a scroll's type, or moves an imprint to a scroll of another type.

- **Prerequisites:** `use_case_quest_lists`, with an imprint in a scroll.
- **Steps:**
  - The user opens the scroll's settings, chooses another type and saves.
  - Or the user opens **Move imprint…**, chooses a scroll of another type and confirms. When the destination is a Dates scroll and the imprint is not already a date, the day dialog opens next.
- **Outcome:** every imprint in the scroll, or the moved imprint, takes the new type and keeps its text, place and notes. A task has a square check-off control and a task number, and counts toward the quest's next task. A quick note shows the date it was added. A tally shows its counts, as `use_case_tally_lists` describes, and gets them back on becoming a tally again. A date shows its leaf and when it is, as `use_case_date_lists` describes. A scroll changed to Dates gives every imprint today's quest day, and an imprint moved into a Dates scroll changes only after the user saves its day in the second dialog. A date moved from one Dates scroll to another keeps its day and moves at once, with no day dialog. That dialog starts on the destination quest’s today. **Cancel** moves nothing. A date that leaves Dates drops its day. A plain imprint shows only its text. A checked-off task that stops being a task takes back its experience, as unchecking does. A plain imprint, task, tally or date holds one line of 1 to 200 characters; a quick note holds 1 to 1000 characters across lines. When any imprint is too long for the new type, the site refuses the change, says why and changes nothing.

## use_case_move_list

The user moves a scroll with all its imprints to another quest.

- **Prerequisites:** Both quests are open to the user. The destination quest is Active. The scroll type is Plain, Tasks, Notes, Tallies or Dates. A performance using the scroll has ended.
- **Steps:**
  - On the scroll page, the user opens **Scroll settings**.
  - They choose the destination in **Quest**, after **Type**. The notice names both quests and says how many imprints go with the scroll.
  - They choose **Save scroll**.
- **Name conflicts:** when the destination quest already has a scroll with the scroll’s name, the site refuses the move and changes nothing, such as “Learn Portuguese already has a scroll named Tasks.” The user can rename the scroll in the same form.
- **Outcome:** The scroll and its imprints move to the end of the destination quest’s scrolls. The site opens the scroll there. The destination quest’s members can see it. The source quest’s members need access to the destination to see it. Tasks get the next task numbers in scroll order and keep their repeats, checkmarks and streaks. The **Quest** field is unavailable for Zotero Collection scrolls and Essays.

## use_case_tally_lists

The user counts something every day, such as words written, mantras recited or books read.

- **Prerequisites:** `use_case_set_up_list`, with a scroll of the type Tallies.
- **Steps:**
  - They add a tally to the scroll, named for what it counts.
  - They choose Increment on its card, enter an amount and add it.
  - They choose Edit today, enter today's new day total and save it.
- **Outcome:** each tally is a card: its name, its day total for today in large type, a bar for each of its last seven quest days by the size of that day's total, and its total over every day. Increment adds the amount to today's day total; Edit today replaces it. The card follows at once, before the server replies; if the server refuses the change, the card goes back, the field opens again with the amount, and the page says why. Both take any number with up to 12 digits before the decimal point and 6 after, fractional or negative; anything else is refused with the reason, and the field keeps it. Numbers show decimal places only when they aren't 0, so 2.50 shows as 2.5 and 3.0 as 3. A below-zero day's bar has the danger color. Escape or Cancel closes the field without saving. The tally's name opens its imprint page. The card's menu offers **Edit imprint**, **Split imprint**, **Move imprint…** and **Remove imprint**. A removed tally that is restored by Undo has its counts again. Changing a tally earns no experience; adding one earns the experience of adding an imprint. Everyone in the quest shares its tallies, with days in the owner's time zone; other users cannot read or change them.

## use_case_date_lists

The user keeps the days of things coming up, such as deadlines, meetings and birthdays, in a Dates scroll.

- **Prerequisites:** `use_case_set_up_list`, with a scroll of the type Dates.
- **Steps:**
  - On the scroll's page, they type a date's text in the search box and choose Add or press Enter.
  - In the Add an imprint dialog, they choose the date's day in the calendar and choose **Add imprint**.
  - Optional: they choose a date's leaf, choose another day and choose **Save**.
- **Outcome:** each imprint is a date: one line of 1 to 200 characters with a day. The scroll shows its dates in day order, and dates on the same day in the order they were added; it has no reorder handles. Beside each date's text is a calendar leaf with its month over its day of the month, and under the text is when it is: "Today", the weekday and "in N days" this week and the next, "in N weeks" or "in N months" further off, with the year first when it isn't this year. A date on today is highlighted and its text is bold. Past dates, those before today's quest day, sit muted under a closed **Past** fold at the top of the scroll, with their count, oldest first, and each says how many days ago it was; the search narrows the fold too. A screen reader can identify the fold by its Past label and count.
  - The Add an imprint dialog, titled "Add imprint to" and the scroll's name, holds the box's text in its Text field and a calendar that starts on Monday, with today chosen, marked and in focus. The arrow keys move a day or a week, Page Up and Page Down a month, and Enter or Space chooses the day in focus; the month buttons turn the calendar a month. Under the calendar, the chosen day shows on a leaf and in words. A screen reader hears each day's full date, and whether it is today or chosen. The dialog moves neither the page nor its scroll position, and fits a 320 px screen.
  - **Add imprint** closes the dialog, empties the search box and focuses it, and highlights the new date in its place. The page names the date's day and offers Undo. A date added before today opens the Past fold to show it. A date with the same text and the same day as another is refused; the dialog stays open and says why. Escape, Cancel, the close button or a click outside closes the dialog, adds nothing and keeps the box's text.
  - A date's leaf opens the Change date dialog, which saves its new day with **Save**. The date's text opens its imprint page. **Edit imprint** in the scroll opens **Change date**. Adding a date earns the experience of adding an imprint; changing its day earns none. A split date's new dates keep its day. Days follow the quest owner's time zone, so a date becomes past when its day ends there. Everyone in the quest shares its dates; other users cannot read or change them. These controls make no model request.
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
  - They choose the quest and one of its scrolls, write the text and choose Add.
  - Into a task scroll, they can choose **Add it checked off** for a task already done.
  - Into a Dates scroll, Quick Add moves to its second step, Date. They choose the date's day in its calendar and choose **Add imprint**, or choose **Back** to change the text.
- **Outcome:** the dialog offers their Active quests, newest first. On a quest's page that quest is chosen; elsewhere the newest is. Type in the quest or scroll field to find a choice by name. Scroll choices show their type. With no Active quest, the dialog says so and links to Quests. The text field is labeled **Task** for a Tasks scroll and **Imprint** for other scrolls. The text becomes an imprint at the top of the chosen scroll, with the scroll's type. A task added checked off is checked off as checking it off in its scroll does: it counts as checked off today, earns Checking off as well as Adding, leaves the quest's open tasks, and its scroll's Undo unchecks it. Only a task scroll offers the choice, which stays as it was for the next text. The Date step shows the text, a calendar with the quest's today chosen and in focus, and the chosen day on a leaf and in words, inside the same dialog; **Back** returns to the text with the text kept. Saving clears the text at once, before the server replies, keeps the quest and scroll chosen and says where the text went, and whether it was checked off, beside Add, without moving the dialog or its controls. Focus moves to the text field when they choose Add. If the server refuses the save, the dialog says why and restores the submitted text if the field is empty. If the user has started another draft, that draft stays. Quick Add takes 1 to 1000 characters once trimmed, and a plain, task or Dates scroll takes one line of up to 200; empty or longer text is refused with the reason, and the text stays. Closing the dialog returns focus to the site panel's button, or to Quick Add when the panel is docked. Another user can't add to the quest. Saving makes no model request.
