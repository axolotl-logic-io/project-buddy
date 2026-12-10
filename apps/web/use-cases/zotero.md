# Zotero

The conventions for these cases are in [the index](README.md#conventions). A Zotero Collection scroll shows the works in one collection of the quest owner's Zotero library as read-only Modern Language Association (MLA) Works Cited entries, with each work's notes beside it. Each Project Buddy account connects at most one Zotero account, and the collection picker shows the collections of that account's personal library. Zotero supplies the entries and decides which works belong to the scroll. The references change only when the quest owner chooses **Sync**. Everyone in the quest shares the scroll's order, which stays in Project Buddy.

## use_case_connect_zotero

The user connects their Zotero account to choose a collection for a quest.

- **Prerequisites:** [`use_case_open_quest`](quests.md#use_case_open_quest), in a quest the user owns.
- **Steps:**
  - The user chooses New scroll under All scrolls on Overview.
  - In the dialog, they choose Zotero Collection as the scroll's type, then **Next**.
  - They choose **Connect Zotero**.
  - They sign in to Zotero if needed and approve access to their personal library and its notes on Zotero's site, with permission to change them.
- **Outcome:** Zotero sends the user back to the New scroll dialog on the quest's Overview, open on its second step, "New scroll · Zotero Collection". The step is a numbered path: Connected, Collection, then the optional Checkmarks. Connected names the Zotero account, and Collection lists the account's collections, with subcollections under their parents and the number of works directly in each. A screen reader hears that Zotero is connected. When the user declines or the connection fails, the dialog says Zotero didn't connect, nothing changes, and the user can try again. Project Buddy connects through [Zotero's OAuth authorization flow](https://www.zotero.org/support/dev/web_api/v3/oauth), so the user never types a Zotero key. Connecting again replaces the earlier connection and ends its access. **Disconnect Zotero** ends Project Buddy's access to the library and keeps the user's Zotero Collection scrolls with their last sync. Only the quest owner sees Zotero Collection in the dialog; quest members see the other types.
- **Next:**
  - `use_case_create_zotero_collection_list`: import a collection as a scroll.

## use_case_create_zotero_collection_list

The quest owner imports a Zotero collection as a scroll.

- **Prerequisites:** `use_case_connect_zotero`.
- **Steps:**
  - The owner selects one collection in the New scroll dialog.
  - Optional: they turn on **Checkable** and name a checkmark tag. When the connection can't change the library, they choose to connect again and approve changes in Zotero first.
  - They choose **Create and sync**.
- **Outcome:** the scroll appears in All scrolls on Overview with the collection's name, after the quest's other scrolls. Its Scroll page shows one read-only MLA Works Cited entry for each work directly in that collection, with the work's notes beside it, as `use_case_note_zotero_reference` describes; attachments and works only in subcollections stay out. Entries start in Works Cited order, which skips opening quotation marks and articles, until someone in the quest reorders them, as `use_case_reorder_zotero_references` describes. They keep their italics and wrap across lines. A subcollection can be chosen for a scroll of its own, and an empty collection makes an empty scroll. The search box and the Filter menu narrow the references, as `use_case_filter_zotero_references` describes, and each reference opens its item in Zotero. The scroll can't take new imprints, and it stays out of Quick Add, moves and performances, and its pinned card has no Add. In a shared quest, the dialog says that everyone in the quest can see the references and checkmarks and mark them. It also says that a checkmark tag applies to the item everywhere in Zotero. A checkable scroll starts with the checkmarks Zotero already holds as that tag. If the quest already has a scroll with the collection's name, the site refuses the import. When the import fails, the dialog keeps the selection and shows the reason, and the owner can try again.
- **Next:**
  - `use_case_sync_zotero_collection_list`: refresh the scroll.
  - `use_case_check_zotero_reference`: change a checkmark.
  - `use_case_note_zotero_reference`: add or edit a note.
  - `use_case_reorder_zotero_references`: put the references in an order of your own.
  - `use_case_bury_zotero_reference`: set a reference aside under Buried, and bring it back.
  - `use_case_filter_zotero_references`: hide checked references, show only the ones with notes, or show the unchecked ones and the ones with notes.

## use_case_sync_zotero_collection_list

The quest owner refreshes the references and sends any waiting checkmark changes and notes.

- **Prerequisites:** `use_case_create_zotero_collection_list`.
- **Steps:**
  - The owner opens the Zotero Collection scroll.
  - They review any waiting checkmark changes and notes. Each affected reference or note says it is waiting to sync, and the count of each shows beside **Sync**, such as "1 checkmark and 1 note waiting".
  - They choose **Sync**.
- **Outcome:** the Scroll page shows the result and the time of the last successful sync. The scroll picks up works added to, edited in and removed from the collection, and their notes as Zotero has them. It takes the collection's new name after a rename, unless the owner has given the scroll a name of its own or another scroll in the quest already uses the new name. It refreshes each reference's default citation text, which the quest's [essays](essays.md#use_case_insert_citation) use. A reference whose title changes keeps its checkmark, and distinct works with identical entries each appear. Until someone reorders the scroll, the sync puts the references in Works Cited order. Once someone has, each remaining reference keeps its place, and works new to the collection go at the end, in Works Cited order among themselves. Only the quest owner can sync; a second sync while one runs says the scroll is syncing already.
- **Checkable scrolls:** choosing **Sync** approves the scroll's waiting changes. Each one adds or removes the checkmark tag on a work still in the collection and keeps the work's other tags and fields. When someone edits the work in Zotero first, the sync reads the newer version before it tries again, as [Zotero's version checks](https://www.zotero.org/support/dev/web_api/v3/write_requests) require. For references with no waiting change, the sync reads the checkmark from the tag in Zotero. A mark made during the sync waits for the next sync when it differs from the checkmark the sync leaves. When a work has left the collection, the result scrolls it as skipped and leaves it untouched in Zotero.
- **Notes:** choosing **Sync** also sends each waiting note to Zotero, as a new child note of its work or as the note's new text. When someone edited the note in Zotero since the last sync, the text written here wins. A note written during the sync waits for the next one. A waiting note whose work has left the collection is dropped.
- **Failed sync:** the scroll keeps its last imported references and the time of its last successful sync, and shows the reason and what to do next, such as connecting Zotero again. When Zotero confirmed some checkmarks or notes before the failure, the result counts them apart from the changes still waiting. The owner can choose **Sync** again to finish the rest.

## use_case_check_zotero_reference

The quest owner or a quest member marks a reference in a checkable Zotero Collection scroll.

- **Prerequisites:** `use_case_create_zotero_collection_list`, with **Checkable** on and a checkmark tag named.
- **Steps:**
  - The user checks or unchecks a reference.
- **Outcome:** everyone in the quest sees the same checkmark and whether it waits to sync. The last change to a reference's checkmark sets the value that waits. Marking a reference back to its checkmark from the last sync clears its waiting change. Zotero gets the change when the quest owner chooses **Sync**. These checkmarks earn no experience and don't affect the quest's next task. Other users can't see or mark the scroll.
- **Shared tags:** scrolls can share a checkmark tag. When two scrolls have opposing waiting changes for the same work and tag, each sync sends the change of the scroll being synced, and the change sent last sets the tag in Zotero. A scroll with no waiting change for that work picks up the tag on its next sync.

## use_case_note_zotero_reference

The quest owner or a quest member writes a note on a reference in a Zotero Collection scroll.

- **Prerequisites:** `use_case_create_zotero_collection_list`.
- **Steps:**
  - The user chooses **Add a note** beside a reference, or **Edit** under one of its notes.
  - They write the note and choose **Save note**.
- **Outcome:** the Scroll page has two columns, Works Cited and Notes. Each note sits in the margin beside its entry in italics, keyed by a small roman numeral that also follows the entry. Under the note, a line names who wrote it, when the site knows their name, and says whether it is in Zotero or waiting to sync. On a narrow screen the notes fold under their entry. A saved note waits for the quest owner's next **Sync**, which sends it to Zotero as a child note of the work. Notes hold 1 to 4000 characters, one paragraph a line. A note with formatting from Zotero, such as a table or bold text, shows as its text, has no **Edit** and is edited in Zotero. Cancel closes the note with no change. Notes earn no experience. Other users can't see or write the scroll's notes.

## use_case_reorder_zotero_references

The quest owner or a quest member puts the references of a Zotero Collection scroll in an order of their own, such as the order they read them in.

- **Prerequisites:** `use_case_create_zotero_collection_list`.
- **Steps:**
  - The user drags a reference's handle to a new place, or focuses the handle and uses the up and down arrow keys.
- **Outcome:** the reference moves at once, and focus stays on its handle. Mouse, pen and touch all drag the handle. The handles stay in view, and they go while a search or a filter narrows the scroll. Everyone in the quest sees the same order, after a reload too. The order stays in Project Buddy: a Zotero collection has no order of its own, so a sync sends nothing to Zotero for it, and each later sync keeps it, as `use_case_sync_zotero_collection_list` describes. A refused move puts the reference back and shows the reason. Moves earn no experience. Other users can't see or reorder the scroll.

## use_case_bury_zotero_reference

The quest owner or a quest member sets aside a reference of a Zotero Collection scroll that they are done with for now, such as one they've decided not to cite, and can bring it back later.

- **Prerequisites:** `use_case_create_zotero_collection_list`.
- **Steps:**
  - The user opens a reference's actions menu with its **⋯** button and chooses **Bury**.
  - Optional: later, they choose **Unbury** in a buried reference's menu.
- **Outcome:** a buried reference leaves the scroll at once for the **Buried** section under it and leaves the count on the Scroll page and Overview. The **Buried** section works like a task scroll's **Done**: a heading with how many references it holds, then the buried references in the scroll's order. Focus moves to the reference's actions button in its new place. A buried reference keeps its checkmark, notes and link to Zotero, and can still be checked and noted, but it can't be reordered. Unburying adds it back to the count and puts it back at its place in the scroll's order: a buried reference keeps that place while the others are reordered around it, so it returns beside the references it sat among, as far as their moves allow. The search and the filters narrow the Buried section as well as the scroll. Everyone in the quest sees the same Buried section, after a reload too. Burials stay in Project Buddy: a sync sends nothing to Zotero for them and keeps the references buried, though a reference that leaves the collection leaves the Buried section too. On Overview, a pinned Zotero Collection scroll folds its buried references under Buried, after the others. A refused burial puts the reference back and shows the reason. Burying earns no experience. Other users can't see or bury the scroll's references.

## use_case_filter_zotero_references

The quest owner or a quest member narrows a Zotero Collection scroll to the references they want to work on, such as the unchecked ones with notes, or the unchecked ones and every one with notes.

- **Prerequisites:** `use_case_create_zotero_collection_list`.
- **Steps:**
  - The user chooses **Filter** beside the scroll's search box.
  - In the menu, they turn on any of **Hide checked**, **Only with notes** and **Unchecked or with notes**.
  - Optional: they choose **Clear filters** to turn every filter off.
- **Outcome:** **Hide checked** hides every reference the page shows as checked, and **Only with notes** shows only the references with at least one note. **Unchecked or with notes** shows every unchecked reference and every reference with a note, checked or not, so it hides only checked references without notes. A waiting checkmark change or note counts the same as a synced one, so a reference checked while **Hide checked** is on leaves the view at once. The filters combine with each other and with the search: a reference shows only when it passes every filter that is on. While any filter is on, the **Filter** button shows how many are on, and while they hide references, the page says how many, such as "3 of 4 references hidden by filters", with **Clear filters**. When no reference is left, the scroll says so. **Hide checked** and **Unchecked or with notes** appear only while the scroll shows checkmarks. The reorder handles go while a filter is on. The filters change only this user's view of this page: other people in the quest and Zotero see no change, and a fresh page load starts with every filter off. Going Back can restore the filters with the page. The search box and the **Filter** button share one row at any width, and the menu works with the keyboard, touch and a screen reader.

## use_case_change_zotero_checkmark_tag

The quest owner changes the checkmark tag or turns off **Checkable**.

- **Prerequisites:** `use_case_create_zotero_collection_list`, with **Checkable** on.
- **Steps:**
  - The owner opens the scroll's settings with the gear on its page.
  - When checkmark changes wait, they sync the scroll or discard the waiting changes.
  - They name a different tag or turn off **Checkable**, and save.
- **Outcome:** while changes wait, the settings ask the owner to sync or discard them before the tag can change. Discarding drops the waiting checkmark changes and notes, and shows each reference's checkmark and notes from the last sync. Saving leaves every tag in Zotero as it is. After a new tag, the Scroll page hides the checkmarks and takes no marks until the next **Sync** reads the new tag from Zotero. Turning off **Checkable** removes the checkmarks. A new checkmark tag needs a connection that can change the library. Only the quest owner can change the settings.

## use_case_recover_zotero_collection_list

The quest owner restores access to a Zotero collection, or keeps or removes the scroll.

- **Prerequisites:** `use_case_create_zotero_collection_list`, and then the collection is deleted, Zotero is disconnected or connected to a different account, or Zotero ends Project Buddy's access.
- **Steps:**
  - The owner opens the scroll and sees why its collection can't be reached.
  - When access can come back, they connect the same Zotero account again and choose **Sync**.
  - Optional: when the collection stays unavailable, they remove the scroll in its settings.
- **Outcome:** the Scroll page says why the collection can't be reached once Project Buddy learns of the loss, from a disconnect or from a failed sync. Meanwhile everyone in the quest can still read and search the last imported references, and checkmarks and notes stay visible with whether they wait to sync. Checkmarks and notes can't change until a sync succeeds, and a successful sync after reconnecting brings the scroll back. The owner can keep the scroll as it is or remove it. Removing the scroll drops its waiting changes and leaves Zotero untouched. Essay citations of its references stay, marked **no longer in Zotero**, as [`use_case_edit_citation`](essays.md#use_case_edit_citation) describes. Importing the collection again makes a new scroll with its own checkmarks.
