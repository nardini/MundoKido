-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('MEDICAMENTO', 'VACINA', 'MATERIAL', 'OUTRO');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('ENTRADA', 'SAIDA', 'AJUSTE', 'APLICACAO');

-- AlterTable
ALTER TABLE "medication" ADD COLUMN     "category" "ProductCategory" NOT NULL DEFAULT 'MEDICAMENTO',
ADD COLUMN     "minStock" DECIMAL(12,3) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "stock_batch" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "medicationId" TEXT NOT NULL,
    "lot" TEXT,
    "expiresAt" DATE,
    "initialQuantity" DECIMAL(12,3) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_batch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movement" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "medicationId" TEXT NOT NULL,
    "batchId" TEXT,
    "administrationId" TEXT,
    "userId" TEXT,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_batch_clinicId_medicationId_idx" ON "stock_batch"("clinicId", "medicationId");

-- CreateIndex
CREATE INDEX "stock_batch_clinicId_expiresAt_idx" ON "stock_batch"("clinicId", "expiresAt");

-- CreateIndex
CREATE INDEX "stock_movement_clinicId_medicationId_createdAt_idx" ON "stock_movement"("clinicId", "medicationId", "createdAt");

-- CreateIndex
CREATE INDEX "stock_movement_clinicId_createdAt_idx" ON "stock_movement"("clinicId", "createdAt");

-- AddForeignKey
ALTER TABLE "stock_batch" ADD CONSTRAINT "stock_batch_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_batch" ADD CONSTRAINT "stock_batch_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "medication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "medication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "stock_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_administrationId_fkey" FOREIGN KEY ("administrationId") REFERENCES "medication_administration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
