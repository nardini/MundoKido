import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requireClinicUser } from "@/lib/session";
import { FISCAL_FIELDS } from "./fields";
import { FiscalForm } from "./form";

export const metadata: Metadata = { title: "Dados fiscais" };

export default async function FiscalPage() {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fiscal = await db.clinicFiscal.findUnique({ where: { clinicId: user.clinicId } });
  const initial = Object.fromEntries(
    FISCAL_FIELDS.map((key) => {
      const value = fiscal?.[key as keyof typeof fiscal];
      return [key, value == null ? "" : key === "issRate" ? String(value).replace(".", ",") : String(value)];
    }),
  );
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Dados fiscais"
        description="Visível só para administradores. Servem para o contador, para o recibo e para a futura emissão de nota fiscal."
      />
      <Card>
        <FiscalForm initial={initial} />
      </Card>
    </div>
  );
}
