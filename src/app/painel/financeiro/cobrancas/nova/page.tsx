import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requireClinicUser } from "@/lib/session";
import { NewChargeForm } from "../../forms";

export const metadata: Metadata = { title: "Nova cobrança" };

export default async function NewChargePage({ searchParams }: PageProps<"/painel/financeiro/cobrancas/nova">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "RECEPCAO"]);
  const { tutor } = await searchParams;
  const tutors = await db.tutor.findMany({
    where: { clinicId: user.clinicId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, pets: { where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } } },
  });
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title="Nova cobrança"
        description="Para vendas e serviços sem atendimento. Atendimentos concluídos já geram cobrança sozinhos."
        back={{ href: "/painel/financeiro", label: "Cobranças" }}
      />
      <Card>
        <NewChargeForm tutors={tutors} initialTutorId={typeof tutor === "string" ? tutor : undefined} />
      </Card>
    </div>
  );
}
