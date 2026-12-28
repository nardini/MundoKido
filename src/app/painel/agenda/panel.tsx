import Link from "next/link";
import { CalendarClock, ExternalLink, FileText, Phone, Printer, Stethoscope, UserRound } from "lucide-react";
import { SpeciesIcon } from "@/components/species-icon";
import { buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatDateTime, formatLongDay, toDateInput, toDateTimeInput, todayIn } from "@/lib/dates";
import { getFormHours } from "@/lib/hours";
import { SPECIES_LABELS, STATUS_COLORS, STATUS_LABELS } from "@/lib/labels";
import type { ClinicUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Reveal } from "../tutores/forms";
import { AppointmentForm } from "./appointment-form";
import { listPetOptions, listVets } from "./data";
import { Drawer } from "./drawer";
import { StatusButtons } from "./status-buttons";

/** Detalhes de uma consulta ao lado da agenda, com status, atendimento e edição. */
export async function AppointmentPanel({ id, user, closeHref }: { id: string; user: ClinicUser; closeHref: string }) {
  const appointment = await db.appointment.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      pet: { include: { tutor: true } },
      vet: { select: { name: true } },
      createdBy: { select: { name: true } },
      medicalRecord: { select: { id: true, diagnosis: true } },
    },
  });

  if (!appointment) {
    return (
      <Drawer closeHref={closeHref} title="Consulta">
        <p className="text-sm text-slate-600">Consulta não encontrada.</p>
      </Drawer>
    );
  }

  const today = todayIn(user.timezone);
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";
  const open = appointment.status === "AGENDADA" || appointment.status === "CONFIRMADA";
  const local = toDateTimeInput(appointment.startsAt, user.timezone);
  const [pets, vets, hours] = open
    ? await Promise.all([listPetOptions(user.clinicId), listVets(user.clinicId), getFormHours(user.clinicId, today)])
    : [[], [], null];
  const { pet } = appointment;

  return (
    <Drawer closeHref={closeHref} title="Consulta">
      <div className="space-y-5">
        <div className={cn("rounded-xl border-l-4 p-4", STATUS_COLORS[appointment.status].card)}>
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
              <SpeciesIcon species={pet.species} className="size-5 text-slate-700" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-slate-900">{pet.name}</h2>
              <p className="text-sm text-slate-600">
                {[SPECIES_LABELS[pet.species], pet.breed].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Badge className="bg-white/80 text-slate-700 ring-slate-300">
              <span className={cn("mr-1.5 size-2 rounded-full", STATUS_COLORS[appointment.status].dot)} aria-hidden />
              {STATUS_LABELS[appointment.status]}
            </Badge>
            {appointment.source === "PORTAL" && <Badge className="bg-teal-50 text-teal-700 ring-teal-200">Online</Badge>}
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-800">
            <CalendarClock className="size-4 text-slate-500" aria-hidden />
            {formatLongDay(toDateInput(appointment.startsAt, user.timezone), user.timezone)}, {local.slice(11, 16)} · {appointment.durationMin} min
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canTreat && open && !appointment.medicalRecord && (
            <Link href={`/painel/prontuario/novo?consulta=${appointment.id}`} className={buttonClasses("primary", "sm")}>
              <Stethoscope className="size-4" aria-hidden /> Iniciar atendimento
            </Link>
          )}
          {appointment.medicalRecord && canTreat && (
            <Link href={`/painel/prontuario/${appointment.medicalRecord.id}`} className={buttonClasses("secondary", "sm")}>
              <FileText className="size-4" aria-hidden /> Ver prontuário
            </Link>
          )}
          {appointment.medicalRecord && canTreat && (
            <a href={`/imprimir/receituario/${appointment.medicalRecord.id}`} target="_blank" rel="noopener" className={buttonClasses("secondary", "sm")}>
              <Printer className="size-4" aria-hidden /> Receituário
            </a>
          )}
          <StatusButtons appointmentId={appointment.id} status={appointment.status} />
        </div>

        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-slate-500">Motivo</dt>
            <dd className="font-medium text-slate-900">{appointment.reason}</dd>
          </div>
          {appointment.notes && (
            <div>
              <dt className="text-slate-500">Observações</dt>
              <dd className="text-slate-800">{appointment.notes}</dd>
            </div>
          )}
          {appointment.medicalRecord?.diagnosis && canTreat && (
            <div>
              <dt className="text-slate-500">Diagnóstico</dt>
              <dd className="text-slate-800">{appointment.medicalRecord.diagnosis}</dd>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-slate-500">Veterinário</dt>
              <dd className="font-medium text-slate-900">{appointment.vet.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Tutor</dt>
              <dd className="flex items-center gap-1.5 font-medium text-slate-900">
                <UserRound className="size-3.5 text-slate-400" aria-hidden />
                <Link href={`/painel/tutores/${pet.tutor.id}`} className="hover:text-teal-700">{pet.tutor.name}</Link>
              </dd>
              <dd className="flex items-center gap-1.5 text-slate-600">
                <Phone className="size-3.5 text-slate-400" aria-hidden />
                <a href={`tel:${pet.tutor.phone.replace(/\D/g, "")}`} className="hover:text-teal-700">{pet.tutor.phone}</a>
              </dd>
            </div>
          </div>
        </dl>

        {open && hours && (
          <Reveal label="Editar consulta">
            <AppointmentForm
              key={appointment.updatedAt.toISOString()}
              appointmentId={appointment.id}
              pets={pets.map((p) => ({ id: p.id, label: `${p.name} (${SPECIES_LABELS[p.species]}) · ${p.tutor.name}` }))}
              vets={vets.map((v) => ({ id: v.id, label: v.name }))}
              hours={hours}
              today={today}
              compact
              initial={{
                petId: appointment.petId,
                vetId: appointment.vetId,
                startsAt: local,
                durationMin: String(appointment.durationMin),
                reason: appointment.reason,
                notes: appointment.notes ?? "",
              }}
            />
          </Reveal>
        )}

        <div className="space-y-1 border-t border-slate-100 pt-4 text-xs text-slate-400">
          {appointment.createdBy && <p>Marcada {appointment.source === "PORTAL" ? "pelo tutor no portal" : `por ${appointment.createdBy.name}`} em {formatDateTime(appointment.createdAt, user.timezone)}</p>}
          <Link href={`/painel/agenda/${appointment.id}`} className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-700">
            Abrir em página inteira <ExternalLink className="size-3" aria-hidden />
          </Link>
        </div>
      </div>
    </Drawer>
  );
}
