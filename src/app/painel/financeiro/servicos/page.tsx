import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatMoney, moneyInput } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";
import { NewServiceForm, ServiceRow } from "./forms";

export const metadata: Metadata = { title: "Serviços e preços" };

export default async function ServicesPage() {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const services = await db.serviceItem.findMany({
    where: { clinicId: user.clinicId },
    orderBy: [{ active: "desc" }, { isDefault: "desc" }, { name: "asc" }],
  });
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Serviços e preços"
        description="O serviço padrão (normalmente a consulta) entra sozinho na cobrança de cada atendimento. O preço dos produtos fica no cadastro de Produtos."
      />
      <Card>
        <NewServiceForm />
      </Card>
      {services.length === 0 ? (
        <EmptyState>Nenhum serviço cadastrado ainda.</EmptyState>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-slate-100">
            {services.map((s) => (
              <ServiceRow
                key={s.id}
                service={{ id: s.id, name: s.name, price: moneyInput(s.price), priceLabel: formatMoney(s.price), isDefault: s.isDefault, active: s.active }}
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
