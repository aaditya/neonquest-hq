-- CP9: LootDrop telemetry. One row per anchor pickup attempt, including
-- empty rolls (defId NULL). Drives drop-curve validation and per-anchor
-- visit analysis. No FK to Player — same precedent as CombatLog /
-- PositionLog.

CREATE TABLE "LootDrop" (
    "id"          BIGSERIAL    NOT NULL,
    "at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "playerAuth"  TEXT         NOT NULL,
    "playerLevel" INTEGER      NOT NULL,
    "anchorId"    TEXT         NOT NULL,
    "anchorX"     DOUBLE PRECISION NOT NULL,
    "anchorY"     DOUBLE PRECISION NOT NULL,
    "defId"       TEXT,
    "quality"     INTEGER,

    CONSTRAINT "LootDrop_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LootDrop_at_idx" ON "LootDrop"("at");
CREATE INDEX "LootDrop_playerAuth_idx" ON "LootDrop"("playerAuth");
CREATE INDEX "LootDrop_defId_idx" ON "LootDrop"("defId");
