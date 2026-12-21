import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackageSearch } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { moneyInput } from "@/lib/finance-labels";
import { requireClinicUser } from "@/lib/session";
import { MedicationForm } from "../medication-form";

export const metadata: Metadata = { title: "Editar produto" };

export default async function EditMedicationPage({ params }: PageProps<"/painel/medicamentos/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const { id } = await params;
  const [medication, others] = await Promise.all([
    db.medication.findFirst({
      where: { id, clinicId: user.clinicId },
      include: { similars: { select: { similarId: true } } },
    }),
    db.medication.findMany({
      where: { clinicId: user.clinicId, category: "MEDICAMENTO", active: true, id: { not: id } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, activeIngredient: true, presentation: true },
    }),
  ]);
  if (!medication) notFound();

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={medication.name}
        description="Edite os dados do produto e os medicamentos similares."
        back={{ href: "/painel/medicamentos", label: "Produtos" }}
        actions={
          <Link href={`/painel/estoque/${medication.id}`} className={buttonClasses("secondary")}>
            <PackageSearch className="size-4" aria-hidden /> Ver estoque
          </Link>
        }
      />
      <Card>
        <MedicationForm
          medicationId={medication.id}
          initial={{
            name: medication.name,
            category: medication.category,
            activeIngredient: medication.activeIngredient ?? "",
            presentation: medication.presentation ?? "",
            unit: medication.unit,
            salePrice: moneyInput(medication.salePrice),
            boosterDays: medication.boosterDays ? String(medication.boosterDays) : "",
            minStock: Number(medication.minStock) > 0 ? String(Number(medication.minStock)).replace(".", ",") : "",
          }}
          similarOptions={others.map((m) => ({
            value: m.id,
            label: m.name,
            hint: [m.activeIngredient, m.presentation].filter(Boolean).join(" · ") || null,
          }))}
          similarIds={medication.similars.map((s) => s.similarId)}
        />
      </Card>
    </div>
  );
}
