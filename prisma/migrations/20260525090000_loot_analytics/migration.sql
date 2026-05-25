-- CP15: Loot analytics materialised views.
--
-- Three views over LootDrop covering the questions CP6 / CP9 were
-- designed to answer:
--
--   1. drop_rate_by_level — drops vs. attempts grouped by snapshot
--      level. The canonical "is the decay curve healthy?" query.
--   2. drops_per_item_by_level — per-item appearance frequency by
--      player level. Spots items that overperform / never appear.
--   3. drops_per_anchor — per-anchor visit / pickup counts. Catches
--      hot spots and dead spots on the map.
--
-- Why materialised (not regular) views: the underlying table is
-- write-heavy (one row per pickup attempt) and the aggregates scan the
-- entire history. Materialised means each `REFRESH` pays the scan
-- once; subsequent reads are O(rows-in-view) ≈ O(distinct-levels) or
-- O(anchors), which is tiny.
--
-- The view names use snake_case (Postgres convention) intentionally —
-- they're not Prisma models, so the schema's PascalCase-for-models rule
-- doesn't apply.
--
-- Unique indexes are required for REFRESH MATERIALIZED VIEW CONCURRENTLY
-- (non-blocking refresh). They also make analytical filters fast.

CREATE MATERIALIZED VIEW loot_drop_rate_by_level AS
SELECT
    "playerLevel"                          AS player_level,
    COUNT(*)                               AS attempts,
    COUNT("defId")                         AS drops,
    CASE WHEN COUNT(*) = 0
         THEN 0
         ELSE COUNT("defId")::float / COUNT(*)
    END                                    AS hit_rate
FROM "LootDrop"
GROUP BY "playerLevel";

CREATE UNIQUE INDEX loot_drop_rate_by_level_pk
    ON loot_drop_rate_by_level (player_level);

CREATE MATERIALIZED VIEW loot_drops_per_item_by_level AS
SELECT
    "defId"                                AS def_id,
    "playerLevel"                          AS player_level,
    COUNT(*)                               AS appearances
FROM "LootDrop"
WHERE "defId" IS NOT NULL
GROUP BY "defId", "playerLevel";

CREATE UNIQUE INDEX loot_drops_per_item_by_level_pk
    ON loot_drops_per_item_by_level (def_id, player_level);

CREATE MATERIALIZED VIEW loot_drops_per_anchor AS
SELECT
    "anchorId"                             AS anchor_id,
    COUNT(*)                               AS visits,
    COUNT("defId")                         AS pickups,
    CASE WHEN COUNT(*) = 0
         THEN 0
         ELSE COUNT("defId")::float / COUNT(*)
    END                                    AS hit_rate,
    -- Float, not int — early on a single attempt at a fractional avg is
    -- a perfectly reasonable answer ("level 3.5") and rounding loses
    -- signal for low-volume anchors.
    AVG("playerLevel")                     AS avg_player_level
FROM "LootDrop"
GROUP BY "anchorId";

CREATE UNIQUE INDEX loot_drops_per_anchor_pk
    ON loot_drops_per_anchor (anchor_id);
