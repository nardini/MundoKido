-- CreateTable
CREATE TABLE "prescription_print" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "printedById" TEXT NOT NULL,
    "printedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_print_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prescription_print_recordId_printedAt_idx" ON "prescription_print"("recordId", "printedAt");

-- AddForeignKey
ALTER TABLE "prescription_print" ADD CONSTRAINT "prescription_print_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_print" ADD CONSTRAINT "prescription_print_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "medical_record"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_print" ADD CONSTRAINT "prescription_print_printedById_fkey" FOREIGN KEY ("printedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
