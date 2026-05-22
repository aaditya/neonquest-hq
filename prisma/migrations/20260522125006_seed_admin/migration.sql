-- Seed the "Admin" player at level 100 with a full mana pool.
--
-- Reasoning for the field values:
--   * level = floor(sqrt(xp / 5))   →  xp = 50_000 is the exact threshold for L100.
--   * manaMax = 100 + level * 10    →  manaMax = 1_100 at L100.
--   * mana is set to manaMax so the seeded account starts topped up.
--
-- UPSERT so re-running this migration on a DB that already has an Admin row
-- (manual prior seed, leftover state, etc.) doesn't fail and brings the row
-- back to the canonical L100 baseline.

INSERT INTO "Player" ("authName", xp, level, mana, "manaMax", "createdAt", "updatedAt")
VALUES ('Admin', 50000, 100, 1100, 1100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("authName") DO UPDATE SET
    xp          = EXCLUDED.xp,
    level       = EXCLUDED.level,
    mana        = EXCLUDED.mana,
    "manaMax"   = EXCLUDED."manaMax",
    "updatedAt" = CURRENT_TIMESTAMP;

-- Audit trail row in the XP ledger so the leap from 0 → 50_000 is traceable
-- to this migration rather than looking like undetected farming.
INSERT INTO "XpLedger" ("playerAuth", delta, reason, "oldXp", "newXp", "oldLevel", "newLevel", at)
VALUES ('Admin', 50000, 'KILL', 0, 50000, 0, 100, CURRENT_TIMESTAMP);
