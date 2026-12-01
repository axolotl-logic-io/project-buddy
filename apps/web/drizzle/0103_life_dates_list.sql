-- Life's Dates list: a new Life now starts with Tasks, Ideas and Dates. This
-- gives every Life that has no Dates list, under any name, an empty one
-- named Dates, after its other lists. Its other lists don't change.
INSERT INTO "lists" ("quest_id", "position", "name", "type")
SELECT "quests"."id", COALESCE(MAX("lists"."position") + 1, 0), 'Dates', 'date'
FROM "quests"
LEFT JOIN "lists" ON "lists"."quest_id" = "quests"."id"
WHERE "quests"."life"
GROUP BY "quests"."id"
HAVING NOT bool_or(COALESCE("lists"."type" = 'date', false));
