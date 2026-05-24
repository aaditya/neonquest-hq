-- CP8: PositionLog. Sampled per-player positions for the Phase 3 replay
-- viewer and the "which anchors actually get visited?" rebalance question.
-- No FK to Player so bot positions land too and per-row writes pay no
-- FK validation cost.

CREATE TABLE "PositionLog" (
    "id"         BIGSERIAL    NOT NULL,
    "at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "playerAuth" TEXT         NOT NULL,
    "x"          DOUBLE PRECISION NOT NULL,
    "y"          DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PositionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PositionLog_at_idx" ON "PositionLog"("at");
CREATE INDEX "PositionLog_playerAuth_at_idx" ON "PositionLog"("playerAuth", "at");
