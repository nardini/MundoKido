import Link from "next/link";
import { CalendarOff, Clock, Stethoscope } from "lucide-react";
import type { AppointmentStatus, Species } from "@/generated/prisma/enums";
import { SpeciesIcon } from "@/components/species-icon";
import { buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { EmptyState } from "@/components/page-header";
import { describeHours, type DayHours } from "@/lib/hours";
import { STATUS_COLORS, STATUS_LABELS, STATUSES } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { StatusButtons } from "./status-buttons";
import { agendaHref, groupBy } from "./href";

export type AgendaItem = {
  id: string;
  day: string; // "YYYY-MM-DD" no fuso da clínica
  time: string; // "HH:mm"
  minutes: number; // minutos desde 00:00
  durationMin: number;
  status: AppointmentStatus;
  reason: string;
  online: boolean; // marcada pelo tutor no portal
  petName: string;
  species: Species;
  tutorName: string;
  tutorPhone: string;
  vetName: string;
  recordId: string | null;
};

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function StatusLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Legenda">
      {STATUSES.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-full", STATUS_COLORS[s].dot)} aria-hidden />
          {STATUS_LABELS[s]}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--color-slate-200)_0_2px,transparent_2px_5px)] ring-1 ring-slate-300" aria-hidden />
        Clínica fechada
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm bg-amber-100 ring-1 ring-amber-300" aria-hidden />
        Horário especial
      </li>
    </ul>
  );
}

const closedBg = "bg-[repeating-linear-gradient(135deg,var(--color-slate-100)_0_6px,var(--color-slate-50)_6px_12px)]";

/* ----------------------------------------------------------------------------- Mês */

function Chip({ item, href }: { item: AgendaItem; href: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      title={`${item.time} · ${item.petName} · ${STATUS_LABELS[item.status]} · ${item.reason}`}
      className={cn("flex items-center gap-1 truncate rounded border-l-2 px-1.5 py-0.5 text-[11px] font-medium transition", STATUS_COLORS[item.status].chip)}
    >
      <span className="tabular-nums opacity-75">{item.time}</span>
      <SpeciesIcon species={item.species} className="size-3" />
      <span className="truncate">{item.petName}</span>
    </Link>
  );
}

export function MonthView({
  days,
  month,
  today,
  items,
  hours,
  vet,
  linkFor,
}: {
  days: string[];
  month: number;
  today: string;
  items: AgendaItem[];
  hours: Map<string, DayHours>;
  vet?: string;
  linkFor: (id: string) => string;
}) {
  const byDay = groupBy(items, (i) => i.day);

  return (
    <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className="grid grid-cols-7 rounded-t-2xl border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
        {WEEKDAYS_SHORT.map((w) => (
          <div key={w} className="py-2.5">{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 [&>*:nth-child(7n)]:border-r-0">
        {days.map((day, index) => {
          const list = byDay.get(day) ?? [];
          const active = list.filter((i) => i.status !== "CANCELADA");
          const h = hours.get(day)!;
          const inMonth = Number(day.slice(5, 7)) - 1 === month;
          const isToday = day === today;
          return (
            <div
              key={day}
              className={cn(
                "group relative flex min-h-28 flex-col gap-1 border-r border-b border-slate-100 p-1.5 sm:min-h-32",
                !h.open && closedBg,
                h.special && h.open && "bg-amber-50/70",
                !inMonth && "opacity-45",
                index === days.length - 7 && "rounded-bl-2xl",
                index === days.length - 1 && "rounded-br-2xl",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <Link
                  href={agendaHref("dia", day, vet)}
                  className={cn(
                    "grid size-7 place-items-center rounded-full text-sm tabular-nums transition hover:bg-teal-100",
                    isToday ? "bg-teal-600 font-semibold text-white hover:bg-teal-700" : "text-slate-700",
                  )}
                  aria-label={`Ver o dia ${day.split("-").reverse().join("/")}`}
                >
                  {Number(day.slice(8))}
                </Link>
                {active.length > 0 && (
                  <span className="rounded-full bg-teal-50 px-1.5 text-[11px] font-semibold text-teal-700 tabular-nums">
                    {active.length}
                  </span>
                )}
              </div>
              {h.special && (
                <p className="truncate rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900" title={h.note ?? undefined}>
                  {h.note}
                </p>
              )}
              {!h.open && !h.special && list.length === 0 && (
                <p className="mt-auto text-center text-[11px] text-slate-400">Fechado</p>
              )}
              <ul className="space-y-0.5">
                {list.slice(0, 3).map((i) => (
                  <li key={i.id}>
                    <Chip item={i} href={linkFor(i.id)} />
                  </li>
                ))}
              </ul>
              {list.length > 3 && (
                // Ao passar o mouse mostra as consultas que não couberam; o clique abre o dia.
                <div className="group/more relative">
                  <Link
                    href={agendaHref("dia", day, vet)}
                    className="block rounded px-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                  >
                    + {list.length - 3} mais
                  </Link>
                  <div className="invisible absolute top-full left-0 z-30 w-52 pt-1 opacity-0 transition-opacity duration-150 group-focus-within/more:visible group-focus-within/more:opacity-100 group-hover/more:visible group-hover/more:opacity-100">
                    <ul className="space-y-0.5 rounded-xl bg-white p-2 shadow-lg ring-1 ring-slate-200">
                      <li className="px-1 pb-1 text-[11px] font-semibold text-slate-500">{list.length} consultas</li>
                      {list.slice(3).map((i) => (
                        <li key={i.id}>
                          <Chip item={i} href={linkFor(i.id)} />
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------- Semana */

const HOUR_PX = 80;

/** Distribui consultas que se sobrepõem em colunas lado a lado. */
function layout(list: AgendaItem[]) {
  const sorted = [...list].sort((a, b) => a.minutes - b.minutes);
  const placed: { item: AgendaItem; lane: number; lanes: number }[] = [];
  let group: typeof placed = [];
  let groupEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    group.forEach((g) => (g.lanes = lanes));
    placed.push(...group);
    group = [];
  };
  for (const item of sorted) {
    if (item.minutes >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => g.item.minutes + g.item.durationMin > item.minutes).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    group.push({ item, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, item.minutes + item.durationMin);
  }
  flush();
  return placed;
}

const toMin = (t: string | null) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

export function WeekView({
  days,
  today,
  items,
  hours,
  vet,
  linkFor,
}: {
  days: string[];
  today: string;
  items: AgendaItem[];
  hours: Map<string, DayHours>;
  vet?: string;
  linkFor: (id: string) => string;
}) {
  const byDay = groupBy(items, (i) => i.day);
  const opens = days.map((d) => hours.get(d)!).filter((h) => h.open);
  let startHour = Math.floor(Math.min(...opens.map((h) => toMin(h.opensAt)!), ...items.map((i) => i.minutes), 8 * 60) / 60);
  let endHour = Math.ceil(Math.max(...opens.map((h) => toMin(h.closesAt)!), ...items.map((i) => i.minutes + i.durationMin), 18 * 60) / 60);
  startHour = Math.max(0, startHour);
  endHour = Math.min(24, endHour);
  const hoursRange = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = hoursRange.length * HOUR_PX;
  const y = (min: number) => ((min - startHour * 60) / 60) * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)] border-b border-slate-200 bg-slate-50">
          <div />
          {days.map((day, index) => {
            const h = hours.get(day)!;
            const isToday = day === today;
            return (
              <Link
                key={day}
                href={agendaHref("dia", day, vet)}
                className="flex flex-col items-center gap-0.5 border-l border-slate-200 py-2 hover:bg-slate-100"
              >
                <span className="text-xs font-semibold uppercase text-slate-500">{WEEKDAYS_SHORT[index]}</span>
                <span className={cn("grid size-8 place-items-center rounded-full text-lg font-semibold tabular-nums", isToday ? "bg-teal-600 text-white" : "text-slate-900")}>
                  {Number(day.slice(8))}
                </span>
                <span className={cn("text-[11px]", h.special ? "font-medium text-amber-700" : "text-slate-500")} title={h.note ?? undefined}>
                  {h.special && !h.open ? h.note : describeHours(h)}
                </span>
              </Link>
            );
          })}
        </div>
        <div className="grid grid-cols-[3.5rem_repeat(7,1fr)]">
          <div className="relative" style={{ height }}>
            {hoursRange.map((hour) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-slate-400" style={{ top: y(hour * 60) }}>
                {hour > startHour && `${String(hour).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const h = hours.get(day)!;
            const open = toMin(h.opensAt);
            const close = toMin(h.closesAt);
            return (
              <div key={day} className={cn("relative border-l border-slate-200", !h.open && closedBg)} style={{ height }}>
                {hoursRange.map((hour) => (
                  <div key={hour} className="absolute inset-x-0 border-t border-slate-100" style={{ top: y(hour * 60) }} />
                ))}
                {h.open && open !== null && close !== null && (
                  <>
                    <div className={cn("absolute inset-x-0 top-0", closedBg)} style={{ height: Math.max(0, y(open)) }} />
                    <div className={cn("absolute inset-x-0 bottom-0", closedBg)} style={{ top: Math.min(height, y(close)) }} />
                  </>
                )}
                {layout(byDay.get(day) ?? []).map(({ item, lane, lanes }) => (
                  <Link
                    key={item.id}
                    href={linkFor(item.id)}
                    scroll={false}
                    title={`${item.time} · ${item.petName} · ${STATUS_LABELS[item.status]} · ${item.reason}`}
                    className={cn("absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-[11px] leading-tight shadow-xs transition", STATUS_COLORS[item.status].chip)}
                    style={{
                      top: y(item.minutes) + 1,
                      height: Math.max(22, (item.durationMin / 60) * HOUR_PX - 2),
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                    }}
                  >
                    <span className="flex items-center gap-1 font-semibold">
                      <SpeciesIcon species={item.species} className="size-3" />
                      <span className="truncate">{item.petName}</span>
                    </span>
                    <span className="block truncate tabular-nums opacity-80">{item.time} · {item.reason}</span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------ Dia */

export function DayView({
  items,
  hours,
  canTreat,
  linkFor,
  selected,
}: {
  items: AgendaItem[];
  hours: DayHours;
  canTreat: boolean;
  linkFor: (id: string) => string;
  selected?: string;
}) {
  return (
    <div className="space-y-4">
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl px-4 py-3 text-sm",
          !hours.open ? "bg-slate-100 text-slate-700" : hours.special ? "bg-amber-50 text-amber-900" : "bg-white text-slate-600 ring-1 ring-slate-200",
        )}
      >
        {hours.open ? <Clock className="size-4" aria-hidden /> : <CalendarOff className="size-4" aria-hidden />}
        <span>
          {hours.open ? `Atendimento das ${hours.opensAt} às ${hours.closesAt}` : "Clínica fechada neste dia"}
          {hours.note && <strong className="font-medium"> · {hours.note}</strong>}
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState>Nenhuma consulta neste dia.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((a) => (
            <li
              key={a.id}
              className={cn(
                "flex flex-wrap items-center gap-4 rounded-xl border-l-4 px-5 py-4 shadow-xs ring-1 ring-slate-200/70 transition",
                STATUS_COLORS[a.status].card,
                selected === a.id && "ring-2 ring-teal-500",
              )}
            >
              <div className="w-16 shrink-0">
                <p className="text-xl font-semibold tabular-nums text-slate-900">{a.time}</p>
                <p className="text-xs text-slate-500">{a.durationMin} min</p>
              </div>
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-white shadow-xs ring-1 ring-slate-200">
                <SpeciesIcon species={a.species} className="size-5 text-slate-700" />
              </div>
              <Link href={linkFor(a.id)} scroll={false} className="group/card min-w-48 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold text-slate-900 group-hover/card:text-teal-700">{a.petName}</span>
                  <Badge className="bg-white/80 text-slate-700 ring-slate-300">
                    <span className={cn("mr-1.5 size-2 rounded-full", STATUS_COLORS[a.status].dot)} aria-hidden />
                    {STATUS_LABELS[a.status]}
                  </Badge>
                  {a.online && <Badge className="bg-teal-50 text-teal-700 ring-teal-200">Online</Badge>}
                </div>
                <p className="text-sm text-slate-700">{a.reason}</p>
                <p className="text-xs text-slate-500">
                  {a.tutorName} · {a.tutorPhone} · {a.vetName}
                </p>
              </Link>
              <div className="flex flex-wrap items-center gap-1">
                {canTreat && (a.status === "AGENDADA" || a.status === "CONFIRMADA") && !a.recordId && (
                  <Link href={`/painel/prontuario/novo?consulta=${a.id}`} className={buttonClasses("primary", "sm")}>
                    <Stethoscope className="size-4" aria-hidden /> Atender
                  </Link>
                )}
                {a.recordId && (
                  <Link href={`/painel/prontuario/${a.recordId}`} className={buttonClasses("secondary", "sm")}>
                    Ver atendimento
                  </Link>
                )}
                <StatusButtons appointmentId={a.id} status={a.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
