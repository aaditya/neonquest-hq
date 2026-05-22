-- The prior seed_admin migration created a row with authName='Admin', but
-- Armagetron emits player names lowercased in PLAYER_ENTERED_GRID. The
-- connecting account always shows up as 'admin', so the L100 row was
-- effectively dead. Insert (or upsert into) the lowercase row and remove
-- the orphan.

INSERT INTO "Player" ("authName", xp, level, mana, "manaMax", "createdAt", "updatedAt")
VALUES ('admin', 50000, 100, 1100, 1100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("authName") DO UPDATE SET
    xp          = EXCLUDED.xp,
    level       = EXCLUDED.level,
    mana        = EXCLUDED.mana,
    "manaMax"   = EXCLUDED."manaMax",
    "updatedAt" = CURRENT_TIMESTAMP;

INSERT INTO "XpLedger" ("playerAuth", delta, reason, "oldXp", "newXp", "oldLevel", "newLevel", at)
VALUES ('admin', 50000, 'KILL', 0, 50000, 0, 100, CURRENT_TIMESTAMP);

-- Cascade deletes will remove any inventory / ledger / session rows that
-- were attached to the orphaned uppercase 'Admin' row.
DELETE FROM "Player" WHERE "authName" = 'Admin';
