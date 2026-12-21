-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('ALUGUEL', 'FORNECEDORES', 'CONTAS_CONSUMO', 'IMPOSTOS', 'SERVICOS', 'MANUTENCAO', 'MARKETING', 'OUTROS');

-- CreateTable
CREATE TABLE "expense" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "supplier" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "dueDate" DATE NOT NULL,
    "seriesId" TEXT,
    "installment" INTEGER,
    "paidAt" DATE,
    "paidMethod" "PaymentMethod",
    "paidById" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_clinicId_dueDate_idx" ON "expense"("clinicId", "dueDate");

-- CreateIndex
CREATE INDEX "expense_clinicId_paidAt_idx" ON "expense"("clinicId", "paidAt");

-- CreateIndex
CREATE INDEX "expense_seriesId_idx" ON "expense"("seriesId");

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
