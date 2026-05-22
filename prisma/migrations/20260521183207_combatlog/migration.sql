-- CreateEnum
CREATE TYPE "CastResult" AS ENUM ('OK', 'REJECTED', 'NO_TARGET', 'ERROR');

-- CreateTable
CREATE TABLE "CombatLog" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "caster" TEXT NOT NULL,
    "spellId" TEXT NOT NULL,
    "targetName" TEXT,
    "targetX" DOUBLE PRECISION,
    "targetY" DOUBLE PRECISION,
    "result" "CastResult" NOT NULL,
    "reason" TEXT,
    "latencyMs" INTEGER,

    CONSTRAINT "CombatLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CombatLog_at_idx" ON "CombatLog"("at");

-- CreateIndex
CREATE INDEX "CombatLog_caster_idx" ON "CombatLog"("caster");

-- CreateIndex
CREATE INDEX "CombatLog_spellId_idx" ON "CombatLog"("spellId");

-- CreateIndex
CREATE INDEX "CombatLog_result_idx" ON "CombatLog"("result");
