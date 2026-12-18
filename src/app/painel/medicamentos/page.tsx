import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { CATEGORY_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { toggleMedicationActive } from "./actions";
import { MedicationForm } from "./medication-form";

export const metadata: Metadata = { title: "Produtos" };

export default async function MedicationsPage() {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const medications = await db.medication.findMany({
    where: { clinicId: user.clinicId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { administrations: true } },
      similars: { select: { similar: { select: { name: true } } } },
    },
  });
  const similarOptions = medications
    .filter((m) => m.category === "MEDICAMENTO" && m.active)
    .map((m) => ({ value: m.id, label: m.name, hint: [m.activeIngredient, m.presentation].filter(Boolean).join(" · ") || null }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produtos"
        description="Medicamentos, vacinas e materiais da clínica. São usados no prontuário e no controle de estoque."
      />
      <Card>
        <h2 className="mb-4 font-semibold">Novo produto</h2>
        <MedicationForm similarOptions={similarOptions} />
      </Card>
      {medications.length === 0 ? (
        <EmptyState>Nenhum produto no catálogo ainda.</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Produto</th>
                <th className="px-6 py-3 font-medium">Categoria</th>
                <th className="px-6 py-3 font-medium">Apresentação</th>
                <th className="px-6 py-3 font-medium">Unidade</th>
                <th className="px-6 py-3 font-medium">Mínimo</th>
                <th className="px-6 py-3 font-medium">Aplicações</th>
                <th className="px-6 py-3 font-medium"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {medications.map((m) => (
                <tr key={m.id} className={m.active ? "" : "text-slate-400"}>
                  <td className="px-6 py-3">
                    <Link href={`/painel/medicamentos/${m.id}`} className="font-medium text-slate-900 hover:text-teal-700">{m.name}</Link>
                    {m.activeIngredient && <p className="text-xs text-slate-500">{m.activeIngredient}</p>}
                    {m.similars.length > 0 && (
                      <p className="text-xs text-slate-500">Similares: {m.similars.map((s) => s.similar.name).join(", ")}</p>
                    )}
                  </td>
                  <td className="px-6 py-3">{CATEGORY_LABELS[m.category]}</td>
                  <td className="px-6 py-3">{m.presentation ?? "—"}</td>
                  <td className="px-6 py-3">{m.unit}</td>
                  <td className="px-6 py-3">{Number(m.minStock) > 0 ? formatDecimal(m.minStock, 3) : "—"}</td>
                  <td className="px-6 py-3">{m._count.administrations}</td>
                  <td className="px-6 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {!m.active && <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Inativo</Badge>}
                      <Link href={`/painel/medicamentos/${m.id}`} className={buttonClasses("ghost", "sm")}>Editar</Link>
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
