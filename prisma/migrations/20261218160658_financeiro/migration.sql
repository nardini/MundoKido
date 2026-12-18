-- CreateEnum
CREATE TYPE "TaxRegime" AS ENUM ('MEI', 'SIMPLES_NACIONAL', 'LUCRO_PRESUMIDO', 'LUCRO_REAL');

-- CreateEnum
CREATE TYPE "ChargeStatus" AS ENUM ('ABERTA', 'PARCIAL', 'PAGA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "ChargeItemKind" AS ENUM ('SERVICO', 'PRODUTO', 'OUTRO');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('DINHEIRO', 'PIX', 'CARTAO_DEBITO', 'CARTAO_CREDITO', 'CARTAO_CREDITO_PARCELADO', 'TRANSFERENCIA', 'OUTRO');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('CLT', 'PJ', 'AUTONOMO', 'ESTAGIO');

-- CreateEnum
CREATE TYPE "PayrollItemKind" AS ENUM ('PROVENTO', 'DESCONTO');

-- AlterTable
ALTER TABLE "medication" ADD COLUMN     "salePrice" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "bankAccount" TEXT,
ADD COLUMN     "bankAgency" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "baseSalary" DECIMAL(10,2),
ADD COLUMN     "employmentType" "EmploymentType",
ADD COLUMN     "payDay" INTEGER,
ADD COLUMN     "pixKey" TEXT;

-- CreateTable
CREATE TABLE "clinic_fiscal" (
    "clinicId" TEXT NOT NULL,
    "legalName" TEXT,
    "tradeName" TEXT,
    "cnpj" TEXT,
    "municipalReg" TEXT,
    "stateReg" TEXT,
    "taxRegime" "TaxRegime",
    "cnae" TEXT,
    "serviceCode" TEXT,
    "issRate" DECIMAL(5,2),
    "fiscalAddress" TEXT,
    "fiscalEmail" TEXT,
    "fiscalPhone" TEXT,
    "techName" TEXT,
    "techCrmv" TEXT,
    "accountantName" TEXT,
    "accountantEmail" TEXT,
    "accountantPhone" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinic_fiscal_pkey" PRIMARY KEY ("clinicId")
);

-- CreateTable
CREATE TABLE "service_item" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charge" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "tutorId" TEXT NOT NULL,
    "petId" TEXT,
    "appointmentId" TEXT,
    "recordId" TEXT,
    "description" TEXT,
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "paid" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "status" "ChargeStatus" NOT NULL DEFAULT 'ABERTA',
    "cancelReason" TEXT,
    "invoiceNumber" TEXT,
    "invoiceDate" DATE,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "charge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charge_item" (
    "id" TEXT NOT NULL,
    "chargeId" TEXT NOT NULL,
    "kind" "ChargeItemKind" NOT NULL,
    "serviceId" TEXT,
    "medicationId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(10,3) NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "charge_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charge_installment" (
    "id" TEXT NOT NULL,
    "chargeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "dueDate" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "charge_installment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "chargeId" TEXT NOT NULL,
    "receiptNumber" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "cardInstallments" INTEGER,
    "notes" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedById" TEXT NOT NULL,
    "reversedAt" TIMESTAMP(3),
    "reversedById" TEXT,
    "reverseReason" TEXT,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_print" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "printedById" TEXT NOT NULL,
    "printedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipt_print_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_entry" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "baseSalary" DECIMAL(10,2) NOT NULL,
    "net" DECIMAL(10,2) NOT NULL,
    "paidAt" DATE,
    "paidMethod" "PaymentMethod",
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_item" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "kind" "PayrollItemKind" NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "payroll_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_item_clinicId_name_key" ON "service_item"("clinicId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "charge_appointmentId_key" ON "charge"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "charge_recordId_key" ON "charge"("recordId");

-- CreateIndex
CREATE INDEX "charge_clinicId_status_idx" ON "charge"("clinicId", "status");

-- CreateIndex
CREATE INDEX "charge_tutorId_idx" ON "charge"("tutorId");

-- CreateIndex
CREATE UNIQUE INDEX "charge_clinicId_number_key" ON "charge"("clinicId", "number");

-- CreateIndex
CREATE INDEX "charge_item_chargeId_idx" ON "charge_item"("chargeId");

-- CreateIndex
CREATE UNIQUE INDEX "charge_installment_chargeId_number_key" ON "charge_installment"("chargeId", "number");

-- CreateIndex
CREATE INDEX "payment_clinicId_paidAt_idx" ON "payment"("clinicId", "paidAt");

-- CreateIndex
CREATE INDEX "payment_chargeId_idx" ON "payment"("chargeId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_clinicId_receiptNumber_key" ON "payment"("clinicId", "receiptNumber");

-- CreateIndex
CREATE INDEX "receipt_print_paymentId_printedAt_idx" ON "receipt_print"("paymentId", "printedAt");

-- CreateIndex
CREATE INDEX "payroll_entry_clinicId_month_idx" ON "payroll_entry"("clinicId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_entry_userId_month_key" ON "payroll_entry"("userId", "month");

-- CreateIndex
CREATE INDEX "payroll_item_entryId_idx" ON "payroll_item"("entryId");

-- AddForeignKey
ALTER TABLE "clinic_fiscal" ADD CONSTRAINT "clinic_fiscal_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_item" ADD CONSTRAINT "service_item_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_tutorId_fkey" FOREIGN KEY ("tutorId") REFERENCES "tutor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_petId_fkey" FOREIGN KEY ("petId") REFERENCES "pet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "medical_record"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge" ADD CONSTRAINT "charge_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge_item" ADD CONSTRAINT "charge_item_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "charge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge_item" ADD CONSTRAINT "charge_item_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "service_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge_item" ADD CONSTRAINT "charge_item_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "medication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charge_installment" ADD CONSTRAINT "charge_installment_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "charge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "charge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_print" ADD CONSTRAINT "receipt_print_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_print" ADD CONSTRAINT "receipt_print_printedById_fkey" FOREIGN KEY ("printedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_entry" ADD CONSTRAINT "payroll_entry_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_entry" ADD CONSTRAINT "payroll_entry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_item" ADD CONSTRAINT "payroll_item_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "payroll_entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
