import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Stethoscope } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SpeciesIcon } from "@/components/species-icon";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatDateTime, toDateInput, toDateTimeInput, todayIn } from "@/lib/dates";
import { SPECIES_LABELS, STATUS_LABELS, STATUS_STYLES } from "@/lib/labels";
import { getFormHours } from "@/lib/hours";
import { requireClinicUser } from "@/lib/session";
import { Reveal } from "../../tutores/forms";
import { AppointmentForm } from "../appointment-form";
import { listPetOptions, listVets } from "../data";
import { StatusButtons } from "../status-buttons";

export const metadata: Metadata = { title: "Consulta" };

export default async function AppointmentPage({ params }: PageProps<"/painel/agenda/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const appointment = await db.appointment.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      pet: { include: { tutor: true } },
      vet: { select: { name: true } },
      createdBy: { select: { name: true } },
      medicalRecord: { select: { id: true } },
    },
  });
  if (!appointment) notFound();

  const today = todayIn(user.timezone);
  const [pets, vets, hours] = await Promise.all([listPetOptions(user.clinicId), listVets(user.clinicId), getFormHours(user.clinicId, today)]);
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";
  const open = appointment.status === "AGENDADA" || appointment.status === "CONFIRMADA";
  const day = toDateInput(appointment.startsAt, user.timezone);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`Consulta de ${appointment.pet.name}`}
        description={formatDateTime(appointment.startsAt, user.timezone)}
        back={{ href: `/painel/agenda?visao=dia&data=${day}`, label: "Agenda do dia" }}
        actions={
          canTreat && open && !appointment.medicalRecord ? (
            <Link href={`/painel/prontuario/novo?consulta=${appointment.id}`} className={buttonClasses("primary")}>
              <Stethoscope className="size-4" aria-hidden /> Iniciar atendimento
            </Link>
          ) : appointment.medicalRecord ? (
            <Link href={`/painel/prontuario/${appointment.medicalRecord.id}`} className={buttonClasses("secondary")}>
              Ver atendimento
            </Link>
          ) : null
        }
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Badge className={STATUS_STYLES[appointment.status]}>{STATUS_LABELS[appointment.status]}</Badge>
          <StatusButtons appointmentId={appointment.id} status={appointment.status} />
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Pet</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              <SpeciesIcon species={appointment.pet.species} className="text-slate-500" />
              <Link href={`/painel/pets/${appointment.pet.id}`} className="text-teal-700 hover:underline">{appointment.pet.name}</Link>
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Tutor</dt>
            <dd className="font-medium">{appointment.pet.tutor.name} · {appointment.pet.tutor.phone}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Veterinário</dt>
            <dd className="font-medium">{appointment.vet.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Duração</dt>
            <dd className="font-medium">{appointment.durationMin} minutos</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Motivo</dt>
            <dd className="font-medium">{appointment.reason}</dd>
          </div>
          {appointment.notes && (
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Observações</dt>
              <dd>{appointment.notes}</dd>
            </div>
          )}
        </dl>
        {appointment.createdBy && (
          <p className="text-xs text-slate-400">Marcada por {appointment.createdBy.name} em {formatDateTime(appointment.createdAt, user.timezone)}</p>
        )}
        {open && (
          <Reveal label="Remarcar ou editar">
            <AppointmentForm
              appointmentId={appointment.id}
              pets={pets.map((p) => ({ id: p.id, label: `${p.name} (${SPECIES_LABELS[p.species]}) · ${p.tutor.name}` }))}
              vets={vets.map((v) => ({ id: v.id, label: v.name }))}
              hours={hours}
              today={today}
              initial={{
                petId: appointment.petId,
                vetId: appointment.vetId,
                startsAt: toDateTimeInput(appointment.startsAt, user.timezone),
                durationMin: String(appointment.durationMin),
                reason: appointment.reason,
                notes: appointment.notes ?? "",
              }}
            />
          </Reveal>
        )}
      </Card>
    </div>
  );
}
