import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Pill, Scale, Thermometer } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { SpeciesIcon } from "@/components/species-icon";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge, formatBirthDate, formatDate, formatDateTime } from "@/lib/dates";
import { ROUTE_LABELS, SEX_LABELS, SPECIES_LABELS, STATUS_LABELS, STATUS_STYLES, formatDecimal } from "@/lib/labels";
import { requirePortalLink } from "@/lib/portal";

export const metadata: Metadata = { title: "Histórico do pet" };

export default async function PortalPetPage({ params }: PageProps<"/portal/pets/[id]">) {
  const { current: link } = await requirePortalLink();
  const { id } = await params;
  const tz = link.timezone;

  const pet = await db.pet.findFirst({
    where: { id, clinicId: link.clinicId, tutorId: link.tutorId },
    include: {
      appointments: {
        where: { medicalRecord: null },
        orderBy: { startsAt: "desc" },
        take: 30,
        include: { vet: { select: { name: true } } },
      },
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
    ["Castrado", pet.neutered ? "Sim" : "Não"],
  ].filter(([, value]) => value) as [string, string][];

  // Linha do tempo: atendimentos registrados + consultas sem atendimento (marcadas, desmarcadas, faltas).
  const timeline = [
    ...pet.medicalRecords.map((r) => ({ kind: "record" as const, at: r.date, record: r })),
    ...pet.appointments.map((a) => ({ kind: "appointment" as const, at: a.startsAt, appointment: a })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const now = new Date();
  const upcoming = timeline
    .filter((i) => i.kind === "appointment" && i.at >= now && (i.appointment.status === "AGENDADA" || i.appointment.status === "CONFIRMADA"))
    .reverse();
  const past = timeline.filter((i) => i.at < now);

  return (
    <div className="space-y-6">
      <PageHeader
        title={pet.name}
        description={[SPECIES_LABELS[pet.species], pet.breed].filter(Boolean).join(" · ")}
        back={{ href: "/portal", label: "Meus pets" }}
        actions={
          pet.active &&
          link.onlineBooking && (
            <Link href={`/portal/agendar?pet=${pet.id}`} className={buttonClasses("primary")}>
              <CalendarPlus className="size-4" aria-hidden /> Agendar consulta
            </Link>
          )
        }
      />

      <Card className="flex flex-wrap items-center gap-6">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
          <SpeciesIcon species={pet.species} className="size-8" />
        </span>
        <dl className="grid flex-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-medium text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Próximas consultas</h2>
          <ul className="space-y-2">
            {upcoming.map((item) =>
              item.kind === "appointment" ? (
                <li key={item.appointment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-5 py-3 text-sm ring-1 ring-slate-200">
                  <span>
                    <span className="font-medium">{formatDateTime(item.appointment.startsAt, tz)}</span> · {item.appointment.reason} ·{" "}
                    <span className="text-slate-500">{item.appointment.vet.name}</span>
                  </span>
                  <Badge className={STATUS_STYLES[item.appointment.status]}>{STATUS_LABELS[item.appointment.status]}</Badge>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Histórico</h2>
        {past.length === 0 ? (
          <EmptyState>Nenhuma consulta ou atendimento ainda.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {past.map((item) =>
              item.kind === "record" ? (
                <li key={item.record.id}>
                  <Card className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-slate-900">
                        Atendimento · {formatDateTime(item.record.date, tz)}
                      </p>
                      <span className="text-sm text-slate-500">{item.record.vet.name}</span>
                    </div>
                    <p className="text-sm text-slate-700">{item.record.complaint}</p>
                    {item.record.diagnosis && (
                      <p className="text-sm"><span className="text-slate-500">Diagnóstico:</span> {item.record.diagnosis}</p>
                    )}
                    {item.record.treatment && (
                      <div className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900">
                        <p className="font-medium">Orientações e prescrição</p>
                        <p className="whitespace-pre-line">{item.record.treatment}</p>
                      </div>
                    )}
                    {(item.record.weightKg || item.record.temperatureC) && (
                      <p className="flex flex-wrap gap-4 text-xs text-slate-600">
                        {item.record.weightKg && (
                          <span className="inline-flex items-center gap-1"><Scale className="size-3.5" aria-hidden /> {formatDecimal(item.record.weightKg)} kg</span>
                        )}
                        {item.record.temperatureC && (
                          <span className="inline-flex items-center gap-1"><Thermometer className="size-3.5" aria-hidden /> {formatDecimal(item.record.temperatureC, 1)} °C</span>
                        )}
                      </p>
                    )}
                    {item.record.administrations.length > 0 && (
                      <div>
                        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <Pill className="size-3.5" aria-hidden /> Aplicado na clínica
                        </p>
                        <ul className="flex flex-wrap gap-2">
                          {item.record.administrations.map((a) => (
                            <li key={a.id} className="rounded-full bg-violet-50 px-3 py-1 text-xs text-violet-800 ring-1 ring-violet-200">
                              {a.medication.name} · {formatDecimal(a.dose, 3)} {a.medication.unit} · {ROUTE_LABELS[a.route]}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>
                </li>
              ) : (
                <li key={item.appointment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-5 py-3 text-sm ring-1 ring-slate-200">
                  <span>
                    <span className="font-medium">{formatDateTime(item.appointment.startsAt, tz)}</span> · {item.appointment.reason} ·{" "}
                    <span className="text-slate-500">{item.appointment.vet.name}</span>
                  </span>
                  <Badge className={STATUS_STYLES[item.appointment.status]}>{STATUS_LABELS[item.appointment.status]}</Badge>
                </li>
              ),
            )}
          </ol>
        )}
      </section>

      <p className="text-xs text-slate-400">Cliente da {link.clinicName} desde {formatDate(pet.createdAt, tz)}</p>
    </div>
  );
}
