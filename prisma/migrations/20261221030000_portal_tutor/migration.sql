-- CreateEnum
CREATE TYPE "AppointmentSource" AS ENUM ('PAINEL', 'PORTAL');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'TUTOR';

-- AlterTable
ALTER TABLE "appointment" ADD COLUMN     "source" "AppointmentSource" NOT NULL DEFAULT 'PAINEL';

-- AlterTable
ALTER TABLE "clinic" ADD COLUMN     "bookingLeadHours" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "onlineBooking" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "tutor" ADD COLUMN     "portalUserId" TEXT;

-- CreateTable
CREATE TABLE "portal_invite" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "tutorId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portal_invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portal_invite_tokenHash_key" ON "portal_invite"("tokenHash");

-- CreateIndex
CREATE INDEX "portal_invite_tutorId_idx" ON "portal_invite"("tutorId");

-- CreateIndex
CREATE INDEX "tutor_portalUserId_idx" ON "tutor"("portalUserId");

-- CreateIndex
CREATE UNIQUE INDEX "tutor_clinicId_portalUserId_key" ON "tutor"("clinicId", "portalUserId");

-- AddForeignKey
ALTER TABLE "tutor" ADD CONSTRAINT "tutor_portalUserId_fkey" FOREIGN KEY ("portalUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_invite" ADD CONSTRAINT "portal_invite_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_invite" ADD CONSTRAINT "portal_invite_tutorId_fkey" FOREIGN KEY ("tutorId") REFERENCES "tutor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_invite" ADD CONSTRAINT "portal_invite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

