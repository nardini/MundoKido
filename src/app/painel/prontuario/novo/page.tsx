import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge, formatDateTime } from "@/lib/dates";
import { SPECIES_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { RecordForm } from "../record-form";

export const metadata: Metadata = { title: "Novo atendimento" };

export default async function NewRecordPage({ searchParams }: PageProps<"/painel/prontuario/novo">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const { pet: petParam, consulta } = await searchParams;

  const appointment =
    typeof consulta === "string"
      ? await db.appointment.findFirst({
          where: { id: consulta, clinicId: user.clinicId },
          select: { id: true, petId: true, reason: true, startsAt: true, medicalRecord: { select: { id: true } } },
        })
      : null;
  const petId = appointment?.petId ?? (typeof petParam === "string" ? petParam : null);
  if (!petId) notFound();

  const [pet, medications] = await Promise.all([
    db.pet.findFirst({ where: { id: petId, clinicId: user.clinicId }, include: { tutor: { select: { name: true } } } }),
    db.medication.findMany({
      where: { clinicId: user.clinicId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, presentation: true },
    }),
  ]);
  if (!pet) notFound();

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={`Atendimento de ${pet.name}`}
        description={
          <>
            {SPECIES_LABELS[pet.species]}
            {pet.breed && ` · ${pet.breed}`}
            {pet.birthDate && ` · ${formatAge(pet.birthDate)}`}
            {pet.weightKg && ` · último peso ${formatDecimal(pet.weightKg)} kg`} · Tutor: {pet.tutor.name}
          </>
        }
        back={{ href: `/painel/pets/${pet.id}`, label: "Ficha do pet" }}
      />
      {appointment && (
        <p className="rounded-lg bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Consulta de {formatDateTime(appointment.startsAt, user.timezone)}: {appointment.reason}. Ao salvar, a consulta fica como concluída.
        </p>
      )}
      {appointment?.medicalRecord ? (
        <p className="text-sm">
          Esta consulta já tem atendimento.{" "}
          <Link href={`/painel/prontuario/${appointment.medicalRecord.id}`} className="text-teal-700 hover:underline">Ver atendimento</Link>
        </p>
      ) : (
        <Card>
          <RecordForm
            petId={pet.id}
            appointmentId={appointment?.id ?? null}
            medications={medications}
            initialComplaint={appointment?.reason}
          />
        </Card>
      )}
    </div>
  );
}
