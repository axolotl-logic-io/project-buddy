-- End participation in legacy quest fights so those fighters can start solo
-- Badlands fights. Fight and fighter rows remain available for replay.
UPDATE fighters
SET left_at = greatest(fighters.joined_at, statement_timestamp()),
    reason = 'release'
FROM fights
WHERE fights.id = fighters.fight_id
  AND fights.quest_id IS NOT NULL
  AND fighters.left_at IS NULL;
