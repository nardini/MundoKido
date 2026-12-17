import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Stethoscope } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { db } from "@/lib/db";
import { addDays, dayRange, formatLongDay, formatTime, isDateInput, todayIn } from "@/lib/dates";
import { SPECIES_LABELS, STATUS_LABELS, STATUS_STYLES } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { listVets } from "./data";
import { StatusButtons } from "./status-buttons";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaPage({ searchParams }: PageProps<"/painel/agenda">) {
  const user = await requireClinicUser();
  const { data, vet, marcada } = await searchParams;
  const today = todayIn(user.timezone);
  const day = isDateInput(data) ? data : today;
  const vetId = typeof vet === "string" && vet ? vet : undefined;
  const { start, end } = dayRange(day, user.timezone);
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";

  const [vets, appointments] = await Promise.all([
    listVets(user.clinicId),
    db.appointment.findMany({
      where: { clinicId: user.clinicId, startsAt: { gte: start, lt: end }, ...(vetId && { vetId }) },
      orderBy: { startsAt: "asc" },
      include: {
        pet: { select: { id: true, name: true, species: true, tutor: { select: { name: true, phone: true } } } },
        vet: { select: { name: true } },
        medicalRecord: { select: { id: true } },
      },
    }),
  ]);

  const link = (d: string) => `/painel/agenda?data=${d}${vetId ? `&vet=${vetId}` : ""}`;
  const active = appointments.filter((a) => a.status !== "CANCELADA");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agenda"
        description={formatLongDay(day, user.timezone)}
        actions={
          <Link href={`/painel/agenda/nova?data=${day}`} className={buttonClasses("primary")}>
            <Plus className="size-4" aria-hidden /> Marcar consulta
          </Link>
        }
      />

      {marcada && (
        <p role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800">Consulta marcada.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={link(addDays(day, -1))} className={buttonClasses("secondary", "md", "px-3")} aria-label="Dia anterior">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <Link href={link(today)} className={buttonClasses(day === today ? "primary" : "secondary")}>Hoje</Link>
        <Link href={link(addDays(day, 1))} className={buttonClasses("secondary", "md", "px-3")} aria-label="Próximo dia">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
        <form className="ml-auto flex flex-wrap items-center gap-2">
          <input type="date" name="data" defaultValue={day} aria-label="Ir para data" className="h-10 rounded-lg px-3 text-sm ring-1 ring-slate-300" />
          <Select name="vet" defaultValue={vetId ?? ""} aria-label="Veterinário" className="w-48">
            <option value="">Todos os veterinários</option>
            {vets.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </Select>
          <button type="submit" className={buttonClasses("secondary")}>Filtrar</button>
        </form>
      </div>

      <p className="text-sm text-slate-500">
        {active.length} {active.length === 1 ? "consulta" : "consultas"} neste dia
      </p>

      {appointments.length === 0 ? (
        <EmptyState>Nenhuma consulta neste dia.</EmptyState>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {appointments.map((a) => (
            <div
              key={a.id}
              className={`flex flex-wrap items-center gap-4 px-6 py-4 ${a.status === "CANCELADA" ? "opacity-60" : ""}`}
            >
              <div className="w-16 shrink-0">
                <p className="text-lg font-semibold tabular-nums">{formatTime(a.startsAt, user.timezone)}</p>
                <p className="text-xs text-slate-500">{a.durationMin} min</p>
              </div>
              <div className="min-w-48 flex-1">
                <Link href={`/painel/agenda/${a.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                  {a.pet.name} <span className="font-normal text-slate-500">({SPECIES_LABELS[a.pet.species]})</span>
                </Link>
                <p className="text-sm text-slate-600">{a.reason}</p>
                <p className="text-xs text-slate-500">
                  {a.pet.tutor.name} · {a.pet.tutor.phone} · {a.vet.name}
                </p>
              </div>
              <Badge className={STATUS_STYLES[a.status]}>{STATUS_LABELS[a.status]}</Badge>
              <div className="flex flex-wrap items-center gap-1">
                {canTreat && (a.status === "AGENDADA" || a.status === "CONFIRMADA") && !a.medicalRecord && (
                  <Link href={`/painel/prontuario/novo?consulta=${a.id}`} className={buttonClasses("primary", "sm")}>
                    <Stethoscope className="size-4" aria-hidden /> Atender
                  </Link>
                )}
                {a.medicalRecord && (
                  <Link href={`/painel/prontuario/${a.medicalRecord.id}`} className={buttonClasses("ghost", "sm")}>
                    Ver atendimento
                  </Link>
                )}
                <StatusButtons appointmentId={a.id} status={a.status} />
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
