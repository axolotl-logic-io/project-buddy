DROP INDEX "fights_one_unsettled_home_idx";--> statement-breakpoint
DROP INDEX "fights_one_unsettled_quest_idx";--> statement-breakpoint
-- Close slots already released before replacing the index predicates.
WITH releases AS (
  SELECT f.id, lead(f.started_at) OVER (
    PARTITION BY f.user_id, f.quest_id ORDER BY f.started_at, f.id
  ) AS next_start,
  (
    SELECT max((participant.value->>'endedAt')::timestamptz)
    FROM jsonb_each(f.settled->'participants') AS participant
  ) AS last_end
  FROM fights f
)
UPDATE fights f
SET closed_at = coalesce(least(releases.next_start, releases.last_end + interval '1 millisecond'), f.started_at)
FROM releases
WHERE f.id = releases.id AND f.settled IS NOT NULL AND f.closed_at IS NULL;--> statement-breakpoint
-- Older closed fights predate fighter rows. Recover their participation
-- times without carrying the saved damage, hits or outcome into replay.
INSERT INTO fighters (fight_id, user_id, joined_at, left_at, reason)
SELECT f.id, u.id, (p.value->>'joinedAt')::timestamptz,
       CASE WHEN p.value->>'outcome' = 'fled' THEN (p.value->>'endedAt')::timestamptz
            ELSE greatest(f.closed_at, (p.value->>'joinedAt')::timestamptz) END,
       CASE WHEN p.value->>'outcome' = 'fled' THEN 'fled' ELSE 'closed' END
FROM fights f
CROSS JOIN LATERAL jsonb_each(f.settled->'participants') p
JOIN users u ON u.id::text = p.key
WHERE NOT EXISTS (
  SELECT 1 FROM fighters existing WHERE existing.fight_id = f.id AND existing.user_id = u.id
);--> statement-breakpoint
UPDATE fights
SET monster = CASE monster
  WHEN 'dawdle-imp' THEN 'snooze-imp'
  WHEN 'half-done' THEN 'lapse-crawler'
END
WHERE monster IN ('dawdle-imp', 'half-done');--> statement-breakpoint
UPDATE fights
SET deadline = started_at + CASE monster
  WHEN 'burnout-wisp' THEN interval '72 hours'
  WHEN 'someday-spectre' THEN interval '168 hours'
  WHEN 'backlog-wyvern' THEN interval '240 hours'
END
WHERE monster IN ('burnout-wisp', 'someday-spectre', 'backlog-wyvern');--> statement-breakpoint
ALTER TABLE "fighters" DROP CONSTRAINT "fighters_valid_reason";--> statement-breakpoint
UPDATE fighters p
SET reason = CASE WHEN f.closed_at IS NULL THEN 'release' ELSE 'closed' END
FROM fights f
WHERE p.fight_id = f.id AND p.reason IN ('defeated', 'slaying', 'expired');--> statement-breakpoint
ALTER TABLE "fighters" ADD CONSTRAINT "fighters_valid_reason"
  CHECK (reason IN ('fled', 'closed', 'removed', 'release'));--> statement-breakpoint
CREATE UNIQUE INDEX "fights_one_open_home_idx" ON "fights" USING btree ("user_id") WHERE "fights"."closed_at" is null and "fights"."quest_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "fights_one_open_quest_idx" ON "fights" USING btree ("quest_id") WHERE "fights"."closed_at" is null and "fights"."quest_id" is not null;--> statement-breakpoint
ALTER TABLE "fights" DROP COLUMN "settled";--> statement-breakpoint
ALTER TABLE "fighters" DROP COLUMN "history";
