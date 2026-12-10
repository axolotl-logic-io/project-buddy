# Quest status

## use_case_change_quest_status

- **Intent:** Mark a quest completed or abandoned.
- **Steps:** Open the quest's Overview, open the quest panel, and choose Complete or Abandon. The panel beside one of the quest's scrolls has no status controls.
- **Outcome:** The quest shows its new status and keeps its work. Any quest fight ends as fled. Undo restores the previous status while its revision is current. The owner and members can change status with or without an active performance.

## use_case_restore_quest

The owner or a member finds a completed or abandoned quest and restores it.

- **Steps:** Open Quests, choose Completed or Abandoned, and choose Restore quest on a card. Alternatively, open the quest's Overview, open the quest panel, and choose Restore quest.
- **Outcome:** The quest returns to Active with its contents intact. Any fight ended by the status change stays ended. The quest list offers Undo even after the restored card leaves the selected list. Status tabs support keyboard navigation; the selected status is preserved in the URL.

Completed and Abandoned quests keep their scrolls and performances. Status changes and Undo replace previous feedback and focus the current result, including when a restored card leaves the list.
