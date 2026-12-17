import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Stethoscope } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge, formatBirthDate, formatDate, formatDateTime } from "@/lib/dates";
import { ROUTE_LABELS, SEX_LABELS, SPECIES_LABELS, STATUS_LABELS, STATUS_STYLES, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { togglePetActive } from "../../tutores/actions";
import { PetForm, Reveal } from "../../tutores/forms";

export const metadata: Metadata = { title: "Ficha do pet" };

export default async function PetPage({ params }: PageProps<"/painel/pets/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";

  const pet = await db.pet.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      tutor: true,
      appointments: { orderBy: { startsAt: "desc" }, take: 20, include: { vet: { select: { name: true } } } },
      medicalRecords: {
        orderBy: { date: "desc" },
        include: {
          vet: { select: { name: true } },
          administrations: { include: { medication: { select: { name: true, unit: true } } } },
        },
      },
    },
  });
  if (!pet) notFound();

  const details = [
    ["Espécie", SPECIES_LABELS[pet.species]],
    ["Raça", pet.breed],
    ["Sexo", SEX_LABELS[pet.sex]],
    ["Nascimento", pet.birthDate && `${formatBirthDate(pet.birthDate)} (${formatAge(pet.birthDate)})`],
    ["Peso", pet.weightKg && `${formatDecimal(pet.weightKg)} kg`],
    ["Pelagem", pet.color],
    ["Castrado", pet.neutered ? "Sim" : "Não"],
  ].filter(([, value]) => value) as [string, string][];

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={pet.name}
        description={
          <>
            Tutor:{" "}
            <Link href={`/painel/tutores/${pet.tutor.id}`} className="font-medium text-teal-700 hover:underline">
              {pet.tutor.name}
            </Link>{" "}
            · {pet.tutor.phone}
          </>
        }
        back={{ href: `/painel/tutores/${pet.tutor.id}`, label: pet.tutor.name }}
        actions={
          pet.active && (
            <>
              <Link href={`/painel/agenda/nova?pet=${pet.id}`} className={buttonClasses("secondary")}>
                <CalendarPlus className="size-4" aria-hidden /> Agendar consulta
              </Link>
              {canTreat && (
                <Link href={`/painel/prontuario/novo?pet=${pet.id}`} className={buttonClasses("primary")}>
                  <Stethoscope className="size-4" aria-hidden /> Novo atendimento
                </Link>
              )}
            </>
          )
        }
      />

      {!pet.active && (
        <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">Este pet está inativo e não aparece para novos agendamentos.</p>
      )}

      <Card className="space-y-4">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-medium text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
        {pet.notes && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{pet.notes}</p>}
        <div className="flex flex-wrap items-start gap-2">
          <Reveal label="Editar dados do pet">
            <PetForm
              tutorId={pet.tutorId}
              petId={pet.id}
              initial={{
                name: pet.name,
                species: pet.species,
                sex: pet.sex,
                breed: pet.breed ?? "",
                color: pet.color ?? "",
                birthDate: pet.birthDate ? pet.birthDate.toISOString().slice(0, 10) : "",
                weightKg: formatDecimal(pet.weightKg) ?? "",
                notes: pet.notes ?? "",
                neutered: String(pet.neutered),
              }}
            />
          </Reveal>
          <form action={togglePetActive}>
            <input type="hidden" name="petId" value={pet.id} />
            <Button type="submit" variant={pet.active ? "danger" : "secondary"} size="sm">
              {pet.active ? "Marcar como inativo" : "Reativar pet"}
            </Button>
          </form>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Prontuário</h2>
        {pet.medicalRecords.length === 0 ? (
          <EmptyState>Nenhum atendimento registrado.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {pet.medicalRecords.map((record) => (
              <li key={record.id}>
                <Card className="space-y-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/painel/prontuario/${record.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                      {formatDateTime(record.date)} · {record.vet.name}
                    </Link>
                    {record.weightKg && <span className="text-xs text-slate-500">{formatDecimal(record.weightKg)} kg</span>}
                  </div>
                  <p className="text-sm text-slate-700">{record.complaint}</p>
                  {record.diagnosis && <p className="text-sm"><span className="text-slate-500">Diagnóstico:</span> {record.diagnosis}</p>}
                  {record.administrations.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {record.administrations.map((a) => (
                        <li key={a.id} className="rounded-full bg-violet-50 px-3 py-1 text-xs text-violet-800 ring-1 ring-violet-200">
                          {a.medication.name} · {formatDecimal(a.dose, 3)} {a.medication.unit} · {ROUTE_LABELS[a.route]}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Consultas</h2>
        {pet.appointments.length === 0 ? (
          <EmptyState>Nenhuma consulta agendada.</EmptyState>
        ) : (
          <Card className="divide-y divide-slate-100 p-0">
            {pet.appointments.map((appointment) => (
              <Link
                key={appointment.id}
                href={`/painel/agenda/${appointment.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-sm hover:bg-slate-50"
              >
                <span>
                  <span className="font-medium">{formatDateTime(appointment.startsAt)}</span> · {appointment.reason} ·{" "}
                  <span className="text-slate-500">{appointment.vet.name}</span>
                </span>
                <Badge className={STATUS_STYLES[appointment.status]}>{STATUS_LABELS[appointment.status]}</Badge>
              </Link>
            ))}
          </Card>
        )}
      </section>

      <p className="text-xs text-slate-400">Cadastrado em {formatDate(pet.createdAt)}</p>
    </div>
  );
}
