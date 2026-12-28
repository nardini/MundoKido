import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { db } from "@/lib/db";
import { addDays, dayRange, formatLongDay, isDateInput, toDateTimeInput, todayIn } from "@/lib/dates";
import { getSpecialDays, getWeekHours, hoursFor } from "@/lib/hours";
import { requireClinicUser } from "@/lib/session";
import { listVets } from "./data";
import { agendaHref, type AgendaView } from "./href";
import { AppointmentPanel } from "./panel";
import { AgendaToolbar } from "./toolbar";
import { DayView, MonthView, StatusLegend, WeekView, type AgendaItem } from "./views";

export const metadata: Metadata = { title: "Agenda" };

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function weekday(day: string) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

function shiftMonth(day: string, amount: number) {
  const date = new Date(`${day.slice(0, 7)}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 10);
}

function shortDate(day: string) {
  return `${Number(day.slice(8))} de ${MONTHS[Number(day.slice(5, 7)) - 1].toLowerCase()}`;
}

export default async function AgendaPage({ searchParams }: PageProps<"/painel/agenda">) {
  const user = await requireClinicUser();
  const { data, vet, marcada, visao, consulta } = await searchParams;
  const openId = typeof consulta === "string" && consulta ? consulta : undefined;
  const view: AgendaView = visao === "dia" || visao === "semana" ? visao : "mes";
  const today = todayIn(user.timezone);
  const day = isDateInput(data) ? data : today;
  const vetId = typeof vet === "string" && vet ? vet : undefined;
  const canTreat = user.role === "ADMIN_CLINICA" || user.role === "VETERINARIO";

  // Dias exibidos e navegação de cada visão
  let days: string[];
  let prev: string;
  let next: string;
  let title: string;
  if (view === "mes") {
    const first = `${day.slice(0, 7)}-01`;
    const start = addDays(first, -weekday(first));
    const lastOfMonth = addDays(shiftMonth(day, 1), -1);
    const end = addDays(lastOfMonth, 6 - weekday(lastOfMonth));
    days = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
    prev = shiftMonth(day, -1);
    next = shiftMonth(day, 1);
    title = `${MONTHS[Number(day.slice(5, 7)) - 1]} de ${day.slice(0, 4)}`;
  } else if (view === "semana") {
    const start = addDays(day, -weekday(day));
    days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    prev = addDays(day, -7);
    next = addDays(day, 7);
    title = `${shortDate(days[0])} a ${shortDate(days[6])}`;
  } else {
    days = [day];
    prev = addDays(day, -1);
    next = addDays(day, 1);
    title = formatLongDay(day, user.timezone);
  }

  const from = dayRange(days[0], user.timezone).start;
  const to = dayRange(days[days.length - 1], user.timezone).end;

  const [vets, appointments, week, specials] = await Promise.all([
    listVets(user.clinicId),
    db.appointment.findMany({
      where: { clinicId: user.clinicId, startsAt: { gte: from, lt: to }, ...(vetId && { vetId }) },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        startsAt: true,
        durationMin: true,
        status: true,
        reason: true,
        source: true,
        pet: { select: { name: true, species: true, tutor: { select: { name: true, phone: true } } } },
        vet: { select: { name: true } },
        medicalRecord: { select: { id: true } },
      },
    }),
    getWeekHours(user.clinicId),
    getSpecialDays(user.clinicId, days[0], days[days.length - 1]),
  ]);

  const items: AgendaItem[] = appointments.map((a) => {
    const local = toDateTimeInput(a.startsAt, user.timezone);
    const time = local.slice(11, 16);
    return {
      id: a.id,
      day: local.slice(0, 10),
      time,
      minutes: Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)),
      durationMin: a.durationMin,
      status: a.status,
      reason: a.reason,
      online: a.source === "PORTAL",
      petName: a.pet.name,
      species: a.pet.species,
      tutorName: a.pet.tutor.name,
      tutorPhone: a.pet.tutor.phone,
      vetName: a.vet.name,
      recordId: a.medicalRecord?.id ?? null,
    };
  });
  const hours = new Map(days.map((d) => [d, hoursFor(d, week, specials)]));
  const linkFor = (id: string) => agendaHref(view, day, vetId, id);
  const activeCount = items.filter((i) => i.status !== "CANCELADA").length;
  const period = view === "mes" ? "neste mês" : view === "semana" ? "nesta semana" : "neste dia";
  const countInView = view === "mes" ? items.filter((i) => i.day.slice(0, 7) === day.slice(0, 7) && i.status !== "CANCELADA").length : activeCount;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda"
        description={`${countInView} ${countInView === 1 ? "consulta" : "consultas"} ${period}`}
        actions={
          <>
            {user.role === "ADMIN_CLINICA" && (
              <Link href="/painel/horarios" className={buttonClasses("secondary")}>
                <Clock className="size-4" aria-hidden /> Horários
              </Link>
            )}
            <Link href={`/painel/agenda/nova?data=${day < today ? today : day}`} className={buttonClasses("primary")}>
              <Plus className="size-4" aria-hidden /> Marcar consulta
            </Link>
          </>
        }
      />

      {marcada && (
        <p role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800">Consulta marcada.</p>
      )}

      <AgendaToolbar view={view} day={day} today={today} prev={prev} next={next} title={title} vet={vetId} vets={vets} />
      <StatusLegend />

      {view === "mes" && <MonthView days={days} month={Number(day.slice(5, 7)) - 1} today={today} items={items} hours={hours} vet={vetId} linkFor={linkFor} />}
      {view === "semana" && <WeekView days={days} today={today} items={items} hours={hours} vet={vetId} linkFor={linkFor} />}
      {view === "dia" && <DayView items={items} hours={hours.get(day)!} canTreat={canTreat} linkFor={linkFor} selected={openId} />}

      {openId && <AppointmentPanel id={openId} user={user} closeHref={agendaHref(view, day, vetId)} />}
    </div>
  );
}
