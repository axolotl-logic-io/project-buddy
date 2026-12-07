ALTER TABLE "lists" ADD COLUMN "pinned_position" integer;
--> statement-breakpoint
-- Pin each quest's first three lists in the order its Overview showed
-- them, essays after the other lists, so no Overview opens empty.
UPDATE "lists" SET "pinned_position" = ranked.place
FROM (
  SELECT id,
         row_number() OVER (
           PARTITION BY quest_id
           ORDER BY (type = 'essay'), position
         ) - 1 AS place
  FROM "lists"
) AS ranked
WHERE "lists".id = ranked.id AND ranked.place < 3;
