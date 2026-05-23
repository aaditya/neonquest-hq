-- CP5: items as first-class entities with provenance.
--
-- Drops InventoryItem (qty-per-(player, kind)) in favour of Item rows with
-- a cuid primary key. Each Item row's ownership history is captured in an
-- append-only, HMAC-signed ItemTransfer table.
--
-- The ItemKind enum is also retired; the in-process ItemDef registry now
-- owns the type model (referenced via Item.defId as plain text). This frees
-- us from a Prisma migration every time a new item def lands.

-- DropTable
DROP TABLE "InventoryItem";

-- DropEnum
DROP TYPE "ItemKind";

-- CreateTable
CREATE TABLE "Item" (
    "id"        TEXT NOT NULL,
    "defId"     TEXT NOT NULL,
    "ownerAuth" TEXT,
    "charges"   INTEGER,
    "quality"   INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemTransfer" (
    "id"        BIGSERIAL NOT NULL,
    "itemId"    TEXT NOT NULL,
    "fromAuth"  TEXT,
    "toAuth"    TEXT,
    "reason"    TEXT NOT NULL,
    "at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signature" TEXT NOT NULL,

    CONSTRAINT "ItemTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Item_ownerAuth_idx" ON "Item"("ownerAuth");

-- CreateIndex
CREATE INDEX "Item_defId_idx" ON "Item"("defId");

-- CreateIndex
CREATE INDEX "ItemTransfer_itemId_idx" ON "ItemTransfer"("itemId");

-- CreateIndex
CREATE INDEX "ItemTransfer_fromAuth_idx" ON "ItemTransfer"("fromAuth");

-- CreateIndex
CREATE INDEX "ItemTransfer_toAuth_idx" ON "ItemTransfer"("toAuth");

-- CreateIndex
CREATE INDEX "ItemTransfer_at_idx" ON "ItemTransfer"("at");

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_ownerAuth_fkey"
    FOREIGN KEY ("ownerAuth") REFERENCES "Player"("authName")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemTransfer" ADD CONSTRAINT "ItemTransfer_itemId_fkey"
    FOREIGN KEY ("itemId") REFERENCES "Item"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
