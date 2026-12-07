-- Keep the first list in quest order and leave existing suffixed names in place.
LOCK TABLE "lists" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
DECLARE
  name_spaces CONSTANT text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
  duplicate record;
  base_name text;
  candidate text;
  suffix text;
  next_number bigint;
BEGIN
  FOR duplicate IN
    SELECT id, quest_id, btrim(name, name_spaces) AS name
    FROM (
      SELECT id, quest_id, name, position,
             row_number() OVER (
               PARTITION BY quest_id, lower(btrim(name, name_spaces))
               ORDER BY position
             ) AS occurrence
      FROM lists
    ) AS ranked
    WHERE occurrence > 1
    ORDER BY quest_id, position
  LOOP
    next_number := 2;
    LOOP
      suffix := ' ' || next_number;
      -- The name form counts supplementary characters as two UTF-16 code units.
      base_name := left(duplicate.name, 80 - length(suffix));
      WHILE length(regexp_replace(base_name, U&'[\+010000-\+10FFFF]', 'xx', 'g'))
            + length(suffix) > 80 LOOP
        base_name := left(base_name, -1);
      END LOOP;
      candidate := rtrim(base_name, name_spaces) || suffix;
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM lists
        WHERE quest_id = duplicate.quest_id
          AND lower(btrim(name, name_spaces)) = lower(candidate)
      );
      next_number := next_number + 1;
    END LOOP;

    UPDATE lists SET name = candidate WHERE id = duplicate.id;
    UPDATE zotero_lists SET custom_name = true WHERE list_id = duplicate.id;
  END LOOP;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX "lists_quest_name_idx" ON "lists" USING btree ("quest_id",lower(btrim("name", U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')));
