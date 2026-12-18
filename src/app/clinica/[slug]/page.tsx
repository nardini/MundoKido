import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarOff, Clock, Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "@/components/logo";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { WEEKDAY_LABELS, dateOnly, getWeekHours, weekdayOf } from "@/lib/hours";
import { cn } from "@/lib/utils";

async function findClinic(slug: string) {
  return db.clinic.findFirst({ where: { slug, active: true } });
}

export async function generateMetadata({ params }: PageProps<"/clinica/[slug]">): Promise<Metadata> {
  const clinic = await findClinic((await params).slug);
  return { title: clinic?.name ?? "Clínica" };
}

/** Página pública da clínica: contato, horário de funcionamento e próximos dias especiais. */
export default async function ClinicPublicPage({ params }: PageProps<"/clinica/[slug]">) {
  const clinic = await findClinic((await params).slug);
  if (!clinic) notFound();

  const today = todayIn(clinic.timezone);
  const [week, specials] = await Promise.all([
    getWeekHours(clinic.id),
    db.specialDay.findMany({
      where: { clinicId: clinic.id, date: { gte: dateOnly(today) } },
      orderBy: { date: "asc" },
      take: 6,
    }),
  ]);
  const todayWeekday = weekdayOf(today);
  const specialToday = specials.find((s) => s.date.toISOString().slice(0, 10) === today);
  const regularToday = week[todayWeekday];
  const openToday = specialToday ? specialToday.open : regularToday.open;
  const hoursToday = specialToday
    ? specialToday.open
      ? `${specialToday.opensAt} às ${specialToday.closesAt}`
      : "Fechado"
    : regularToday.open
      ? `${regularToday.opensAt} às ${regularToday.closesAt}`
      : "Fechado";
  const order = [1, 2, 3, 4, 5, 6, 0];
  const phoneDigits = clinic.phone?.replace(/\D/g, "");

  return (
    <div className="flex flex-1 flex-col">
      <header className="relative overflow-hidden bg-gradient-to-br from-teal-600 to-teal-800 text-white">
        <div className="mx-auto max-w-4xl px-6 py-14">
          <p className="text-sm font-medium text-teal-100">Clínica veterinária</p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">{clinic.name}</h1>
          <p className={cn("mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium", openToday ? "bg-white/15" : "bg-black/20")}>
            <span className={cn("size-2 rounded-full", openToday ? "bg-emerald-300" : "bg-rose-300")} aria-hidden />
            Hoje: {hoursToday}
            {specialToday && ` · ${specialToday.note}`}
          </p>
          {phoneDigits && (
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={`tel:${phoneDigits}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 shadow hover:bg-teal-50">
                <Phone className="size-4" aria-hidden /> Ligar para agendar
              </a>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-4xl flex-1 gap-6 px-6 py-10 md:grid-cols-5">
        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:col-span-3 md:self-start">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Clock className="size-4 text-teal-600" aria-hidden /> Horário de funcionamento
          </h2>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {order.map((weekday) => {
              const h = week[weekday];
              const isToday = weekday === todayWeekday;
              return (
                <li key={weekday} className={cn("flex justify-between py-2.5", isToday && "font-semibold text-teal-800")}>
                  <span>{WEEKDAY_LABELS[weekday]}{isToday && " (hoje)"}</span>
                  <span className={cn("tabular-nums", !h.open && "text-slate-400")}>{h.open ? `${h.opensAt} às ${h.closesAt}` : "Fechado"}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-6 md:col-span-2">
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="font-semibold text-slate-900">Contato</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              {clinic.phone && (
                <li className="flex items-center gap-2">
                  <Phone className="size-4 text-teal-600" aria-hidden />
                  <a href={`tel:${phoneDigits}`} className="hover:text-teal-700">{clinic.phone}</a>
                </li>
              )}
              {clinic.email && (
                <li className="flex items-center gap-2">
                  <Mail className="size-4 text-teal-600" aria-hidden />
                  <a href={`mailto:${clinic.email}`} className="break-all hover:text-teal-700">{clinic.email}</a>
                </li>
              )}
              {clinic.address && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-teal-700"
                  >
                    {clinic.address}
                  </a>
                </li>
              )}
              {!clinic.phone && !clinic.email && !clinic.address && <li className="text-slate-500">Contato não informado.</li>}
            </ul>
          </section>

          {specials.length > 0 && (
            <section className="rounded-2xl bg-amber-50 p-6 ring-1 ring-amber-200">
              <h2 className="flex items-center gap-2 font-semibold text-amber-900">
                <CalendarOff className="size-4" aria-hidden /> Datas especiais
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-amber-900">
                {specials.map((s) => (
                  <li key={s.id} className="flex justify-between gap-3">
                    <span>
                      <span className="font-medium tabular-nums">{formatBirthDate(s.date).slice(0, 5)}</span> · {s.note}
                    </span>
                    <span className="shrink-0 tabular-nums">{s.open ? `${s.opensAt}–${s.closesAt}` : "Fechado"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 text-xs text-slate-500">
          <span>Agenda e prontuário com</span>
          <Logo />
        </div>
      </footer>
    </div>
  );
}
