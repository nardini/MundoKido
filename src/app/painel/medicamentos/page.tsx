import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requireClinicUser } from "@/lib/session";
import { toggleMedicationActive } from "./actions";
import { MedicationForm } from "./medication-form";

export const metadata: Metadata = { title: "Medicamentos" };

export default async function MedicationsPage() {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const medications = await db.medication.findMany({
    where: { clinicId: user.clinicId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { administrations: true } } },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Medicamentos"
        description="Catálogo usado para registrar o que foi aplicado em cada atendimento. O controle de estoque entra no próximo passo."
      />
      <Card>
        <h2 className="mb-4 font-semibold">Novo medicamento</h2>
        <MedicationForm />
      </Card>
      {medications.length === 0 ? (
        <EmptyState>Nenhum medicamento no catálogo ainda.</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Medicamento</th>
                <th className="px-6 py-3 font-medium">Apresentação</th>
                <th className="px-6 py-3 font-medium">Unidade</th>
                <th className="px-6 py-3 font-medium">Aplicações</th>
                <th className="px-6 py-3 font-medium"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {medications.map((m) => (
                <tr key={m.id} className={m.active ? "" : "text-slate-400"}>
                  <td className="px-6 py-3">
                    <p className="font-medium text-slate-900">{m.name}</p>
                    {m.activeIngredient && <p className="text-xs text-slate-500">{m.activeIngredient}</p>}
                  </td>
                  <td className="px-6 py-3">{m.presentation ?? "—"}</td>
                  <td className="px-6 py-3">{m.unit}</td>
                  <td className="px-6 py-3">{m._count.administrations}</td>
                  <td className="px-6 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {!m.active && <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Inativo</Badge>}
                      <form action={toggleMedicationActive}>
                        <input type="hidden" name="medicationId" value={m.id} />
                        <Button type="submit" size="sm" variant="ghost">{m.active ? "Desativar" : "Reativar"}</Button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
