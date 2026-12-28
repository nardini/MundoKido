import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { requireClinicUser } from "@/lib/session";
import { dayOf } from "@/lib/vaccines";
import { deleteVaccination } from "../actions";
import { VaccinationForm } from "../forms";

export const metadata: Metadata = { title: "Editar vacina" };

export default async function EditVaccinationPage({ params }: PageProps<"/painel/vacinas/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";

  const dose = await db.vaccination.findFirst({
    where: { id, clinicId: user.clinicId },
    include: { pet: { select: { id: true, name: true } }, administration: { select: { recordId: true } }, vet: { select: { name: true } } },
  });
  if (!dose) notFound();
  // A recepção só mexe nas doses de outra clínica que ela mesma pode registrar.
  if (!canTreat && (!dose.external || dose.administrationId)) redirect(`/painel/pets/${dose.pet.id}#vacinas`);

  const [products, vets] = await Promise.all([
    db.medication.findMany({
      where: { clinicId: user.clinicId, category: "VACINA", OR: [{ active: true }, { id: dose.medicationId ?? undefined }] },
      orderBy: { name: "asc" },
      select: { id: true, name: true, boosterDays: true },
    }),
    db.user.findMany({
      where: { clinicId: user.clinicId, active: true, role: { in: ["VETERINARIO", "ADMIN_CLINICA"] } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const locked = Boolean(dose.administrationId);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`${dose.name} · ${dose.pet.name}`}
        description={`Aplicada em ${formatBirthDate(dose.appliedAt)}${dose.vet ? ` por ${dose.vet.name}` : ""}`}
        back={{ href: `/painel/pets/${dose.pet.id}#vacinas`, label: `Carteira de ${dose.pet.name}` }}
      />
      {locked && dose.administration && (
        <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Esta dose veio do{" "}
          <Link href={`/painel/prontuario/${dose.administration.recordId}`} className="font-medium text-teal-700 hover:underline">
            atendimento
          </Link>
          : vacina, data e veterinário ficam como no prontuário.
        </p>
      )}
      <Card>
        <VaccinationForm
          petId={dose.pet.id}
          vaccinationId={dose.id}
          products={products}
          vets={vets}
          today={todayIn(user.timezone)}
          canTreat={canTreat}
          locked={locked}
          initial={{
            medicationId: dose.medicationId ?? "",
            name: dose.medicationId ? "" : dose.name,
            appliedAt: dayOf(dose.appliedAt),
            nextDoseAt: dose.nextDoseAt ? dayOf(dose.nextDoseAt) : "",
            lot: dose.lot ?? "",
            manufacturer: dose.manufacturer ?? "",
            vetId: dose.vetId ?? "",
            externalPlace: dose.externalPlace ?? "",
            notes: dose.notes ?? "",
            external: dose.external ? "on" : "",
          }}
        />
      </Card>
      {!locked && canTreat && (
        <form action={deleteVaccination}>
          <input type="hidden" name="vaccinationId" value={dose.id} />
          <Button type="submit" variant="danger" size="sm">Apagar este registro</Button>
        </form>
      )}
    </div>
  );
}
