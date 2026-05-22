-- CreateEnum
CREATE TYPE "ItemKind" AS ENUM ('POTION_RED', 'POTION_BROWN');

-- CreateEnum
CREATE TYPE "XpReason" AS ENUM ('KILL', 'ROUND_END', 'SUICIDE', 'TEAMKILL', 'POTION_BROWN');

-- CreateTable
CREATE TABLE "Player" (
    "authName" TEXT NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "level" INTEGER NOT NULL DEFAULT 0,
    "mana" INTEGER NOT NULL DEFAULT 100,
    "manaMax" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("authName")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" SERIAL NOT NULL,
    "playerAuth" TEXT NOT NULL,
    "kind" "ItemKind" NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XpLedger" (
    "id" BIGSERIAL NOT NULL,
    "playerAuth" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" "XpReason" NOT NULL,
    "oldXp" INTEGER NOT NULL,
    "newXp" INTEGER NOT NULL,
    "oldLevel" INTEGER NOT NULL,
    "newLevel" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" BIGSERIAL NOT NULL,
    "playerAuth" TEXT NOT NULL,
    "ipAddress" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),
    "kills" INTEGER NOT NULL DEFAULT 0,
    "deaths" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Player_xp_idx" ON "Player"("xp" DESC);

-- CreateIndex
CREATE INDEX "InventoryItem_playerAuth_idx" ON "InventoryItem"("playerAuth");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_playerAuth_kind_key" ON "InventoryItem"("playerAuth", "kind");

-- CreateIndex
CREATE INDEX "XpLedger_playerAuth_idx" ON "XpLedger"("playerAuth");

-- CreateIndex
CREATE INDEX "XpLedger_at_idx" ON "XpLedger"("at");

-- CreateIndex
CREATE INDEX "Session_playerAuth_idx" ON "Session"("playerAuth");

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_playerAuth_fkey" FOREIGN KEY ("playerAuth") REFERENCES "Player"("authName") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpLedger" ADD CONSTRAINT "XpLedger_playerAuth_fkey" FOREIGN KEY ("playerAuth") REFERENCES "Player"("authName") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_playerAuth_fkey" FOREIGN KEY ("playerAuth") REFERENCES "Player"("authName") ON DELETE CASCADE ON UPDATE CASCADE;

