-- AlterTable
ALTER TABLE "medication" ADD COLUMN     "boosterDays" INTEGER;

-- CreateTable
CREATE TABLE "vaccination" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "medicationId" TEXT,
    "name" TEXT NOT NULL,
    "appliedAt" DATE NOT NULL,
    "nextDoseAt" DATE,
    "lot" TEXT,
    "manufacturer" TEXT,
    "external" BOOLEAN NOT NULL DEFAULT false,
    "externalPlace" TEXT,
    "vetId" TEXT,
    "administrationId" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vaccination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vaccination_administrationId_key" ON "vaccination"("administrationId");

-- CreateIndex
CREATE INDEX "vaccination_petId_appliedAt_idx" ON "vaccination"("petId", "appliedAt");

-- CreateIndex
CREATE INDEX "vaccination_clinicId_nextDoseAt_idx" ON "vaccination"("clinicId", "nextDoseAt");

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_petId_fkey" FOREIGN KEY ("petId") REFERENCES "pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "medication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_vetId_fkey" FOREIGN KEY ("vetId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_administrationId_fkey" FOREIGN KEY ("administrationId") REFERENCES "medication_administration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccination" ADD CONSTRAINT "vaccination_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Vacinas já aplicadas em atendimentos entram na carteira (sem reforço previsto: a clínica completa depois).
INSERT INTO "vaccination" ("id", "clinicId", "petId", "medicationId", "name", "appliedAt", "lot", "vetId", "administrationId", "createdById", "createdAt", "updatedAt")
SELECT
    'vac_' || ma."id",
    ma."clinicId",
    r."petId",
    m."id",
    m."name",
    (r."date" AT TIME ZONE 'UTC' AT TIME ZONE c."timezone")::date,
    (
        SELECT b."lot" FROM "stock_movement" sm
        JOIN "stock_batch" b ON b."id" = sm."batchId"
        WHERE sm."administrationId" = ma."id"
        ORDER BY sm."createdAt" ASC
        LIMIT 1
    ),
    r."vetId",
    ma."id",
    r."vetId",
    ma."createdAt",
    CURRENT_TIMESTAMP
FROM "medication_administration" ma
JOIN "medication" m ON m."id" = ma."medicationId"
JOIN "medical_record" r ON r."id" = ma."recordId"
JOIN "clinic" c ON c."id" = ma."clinicId"
WHERE m."category" = 'VACINA';
