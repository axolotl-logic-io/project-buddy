-- The roster changed (#1474): each stored fight moves to the new monster that
-- took its old monster's place, with the same circle, attack and hit points.
UPDATE "fights" SET "monster" = CASE "monster"
  WHEN 'ink-imp' THEN 'dawdle-imp'
  WHEN 'candle-moth' THEN 'burnout-wisp'
  WHEN 'dust-wraith' THEN 'clutter-gnome'
  WHEN 'margin-gremlin' THEN 'someday-spectre'
  WHEN 'hollow-clerk' THEN 'blank-book'
  WHEN 'ledger-wyrm' THEN 'half-done'
  WHEN 'snooze-hydra' THEN 'backlog-wyvern'
  WHEN 'the-unfinished' THEN 'busywork-hydra'
  ELSE "monster"
END;
