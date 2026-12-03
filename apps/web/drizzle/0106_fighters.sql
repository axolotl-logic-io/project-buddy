CREATE TABLE "fighters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fight_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone,
	"reason" text,
	"history" jsonb,
	CONSTRAINT "fighters_valid_departure" CHECK (("fighters"."left_at" is null and "fighters"."reason" is null) or
          ("fighters"."left_at" is not null and "fighters"."left_at" >= "fighters"."joined_at" and "fighters"."reason" is not null)),
	CONSTRAINT "fighters_valid_reason" CHECK ("fighters"."reason" in ('fled', 'defeated', 'slaying', 'closed', 'removed', 'release'))
);
--> statement-breakpoint
ALTER TABLE "fighters" ADD CONSTRAINT "fighters_fight_id_fights_id_fk" FOREIGN KEY ("fight_id") REFERENCES "public"."fights"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fighters" ADD CONSTRAINT "fighters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fighters_fight_idx" ON "fighters" USING btree ("fight_id");--> statement-breakpoint
CREATE INDEX "fighters_user_joined_idx" ON "fighters" USING btree ("user_id","joined_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fighters_one_active_idx" ON "fighters" USING btree ("user_id") WHERE "fighters"."left_at" is null;
--> statement-breakpoint
-- Preserve the old intervals up to release. When fights overlap, keep the
-- Home fight first, then the most recently started quest fight.
WITH candidates AS (
  SELECT f.id AS fight_id, f.user_id, f.started_at AS joined_at,
         f.started_at, false AS quest_fight,
         LEAST(f.fled_at, f.closed_at) AS ended_at
  FROM fights f
  WHERE f.settled IS NULL AND f.user_id IS NOT NULL
  UNION ALL
  SELECT f.id, access.user_id,
         GREATEST(f.started_at, access.joined_at, u.health_since),
         f.started_at, true,
         LEAST(f.fled_at, f.closed_at, CASE WHEN q.status <> 'active' THEN now() END)
  FROM fights f
  JOIN quests q ON q.id = f.quest_id
  CROSS JOIN LATERAL (
    SELECT q.user_id, f.started_at AS joined_at
    UNION ALL
    SELECT m.user_id, m.joined_at FROM quest_members m WHERE m.quest_id = q.id
  ) access
  JOIN users u ON u.id = access.user_id
  WHERE f.settled IS NULL
), ranked AS (
  SELECT *, row_number() OVER (
    PARTITION BY user_id, (ended_at IS NULL)
    ORDER BY quest_fight, started_at DESC, fight_id
  ) AS preference
  FROM candidates
  WHERE ended_at IS NULL OR joined_at <= ended_at
)
INSERT INTO fighters (fight_id, user_id, joined_at, left_at, reason)
SELECT fight_id, user_id, joined_at,
       CASE WHEN ended_at IS NOT NULL THEN ended_at
            WHEN preference > 1 THEN GREATEST(now(), joined_at) END,
       CASE WHEN ended_at IS NOT NULL THEN 'closed'
            WHEN preference > 1 THEN 'release' END
FROM ranked;
--> statement-breakpoint
UPDATE fights f SET closed_at = now()
WHERE f.quest_id IS NOT NULL AND f.settled IS NULL
  AND f.fled_at IS NULL AND f.closed_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM fighters p WHERE p.fight_id = f.id AND p.left_at IS NULL
  );
