import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { moneyInput } from "@/lib/finance-labels";
import { ROLE_LABELS } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { PersonPayrollForm } from "../../forms";

export const metadata: Metadata = { title: "Dados de pagamento" };

export default async function PersonPayrollPage({ params }: PageProps<"/painel/financeiro/folha/pessoa/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const { id } = await params;
  const person = await db.user.findFirst({ where: { id, clinicId: user.clinicId } });
  if (!person) notFound();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={person.name}
        description={`${ROLE_LABELS[person.role]} · dados usados na folha de pagamento`}
        back={{ href: "/painel/financeiro/folha", label: "Folha de pagamento" }}
      />
      <Card>
        <PersonPayrollForm
          userId={person.id}
          initial={{
            employmentType: person.employmentType ?? "",
            baseSalary: moneyInput(person.baseSalary),
            payDay: person.payDay ? String(person.payDay) : "",
            bankName: person.bankName ?? "",
            bankAgency: person.bankAgency ?? "",
            bankAccount: person.bankAccount ?? "",
            pixKey: person.pixKey ?? "",
          }}
        />
      </Card>
    </div>
  );
}
