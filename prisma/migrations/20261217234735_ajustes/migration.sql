-- AlterTable
ALTER TABLE "user" ADD COLUMN     "addressNumber" TEXT,
ADD COLUMN     "birthDate" DATE,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "complement" TEXT,
ADD COLUMN     "cpf" TEXT,
ADD COLUMN     "crmv" TEXT,
ADD COLUMN     "crmvUf" TEXT,
ADD COLUMN     "district" TEXT,
ADD COLUMN     "emergencyName" TEXT,
ADD COLUMN     "emergencyPhone" TEXT,
ADD COLUMN     "emergencyRelation" TEXT,
ADD COLUMN     "hiredAt" DATE,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "rg" TEXT,
ADD COLUMN     "specialty" TEXT,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "street" TEXT,
ADD COLUMN     "zipCode" TEXT;

-- CreateTable
CREATE TABLE "medication_similar" (
    "medicationId" TEXT NOT NULL,
    "similarId" TEXT NOT NULL,

    CONSTRAINT "medication_similar_pkey" PRIMARY KEY ("medicationId","similarId")
);

-- CreateTable
CREATE TABLE "opening_hours" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "open" BOOLEAN NOT NULL DEFAULT true,
    "opensAt" TEXT NOT NULL DEFAULT '08:00',
    "closesAt" TEXT NOT NULL DEFAULT '18:00',

    CONSTRAINT "opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "special_day" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "open" BOOLEAN NOT NULL DEFAULT false,
    "opensAt" TEXT,
    "closesAt" TEXT,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "special_day_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "medication_similar_similarId_idx" ON "medication_similar"("similarId");

-- CreateIndex
CREATE UNIQUE INDEX "opening_hours_clinicId_weekday_key" ON "opening_hours"("clinicId", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "special_day_clinicId_date_key" ON "special_day"("clinicId", "date");

-- AddForeignKey
ALTER TABLE "medication_similar" ADD CONSTRAINT "medication_similar_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "medication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medication_similar" ADD CONSTRAINT "medication_similar_similarId_fkey" FOREIGN KEY ("similarId") REFERENCES "medication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opening_hours" ADD CONSTRAINT "opening_hours_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "special_day" ADD CONSTRAINT "special_day_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
