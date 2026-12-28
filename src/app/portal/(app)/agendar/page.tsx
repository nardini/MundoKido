import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { getAvailableSlots, listBookableVets, listBookingDays } from "@/lib/booking";
import { formatLongDay } from "@/lib/dates";
import { requirePortalLink } from "@/lib/portal";
import { cn } from "@/lib/utils";
import { BookingForm } from "./form";

export const metadata: Metadata = { title: "Agendar consulta" };

function weekdayShort(day: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short" }).format(new Date(`${day}T12:00:00Z`)).replace(".", "");
}

export default async function BookingPage({ searchParams }: PageProps<"/portal/agendar">) {
  const { current: link } = await requirePortalLink();
  const params = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

  if (!link.onlineBooking) {
    return (
      <div className="space-y-6">
        <PageHeader title="Agendar consulta" back={{ href: "/portal", label: "Início" }} />
        <Card>
          <p className="text-slate-700">
            A {link.clinicName} ainda não aceita agendamentos pelo portal.
            {link.clinicPhone && <> Para marcar, ligue para {link.clinicPhone}.</>}
          </p>
        </Card>
      </div>
    );
  }

  const [pets, vets, days] = await Promise.all([
    db.pet.findMany({ where: { clinicId: link.clinicId, tutorId: link.tutorId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    listBookableVets(link.clinicId),
    listBookingDays(link.clinicId, link.timezone),
  ]);
  const vetId = vets.some((v) => v.id === str(params.vet)) ? str(params.vet) : "";
  const petId = pets.some((p) => p.id === str(params.pet)) ? str(params.pet) : (pets[0]?.id ?? "");
  const slotInput = { clinicId: link.clinicId, timezone: link.timezone, leadHours: link.bookingLeadHours, vetId: vetId || null };

  // Dia escolhido; sem escolha, o primeiro dia aberto que ainda tem horário livre.
  let day = days.find((d) => d.day === str(params.data) && d.open)?.day ?? "";
  let result = day ? await getAvailableSlots({ ...slotInput, day }) : null;
  if (!day) {
    const openDays = days.filter((d) => d.open).slice(0, 10);
    for (const d of openDays) {
      const r = await getAvailableSlots({ ...slotInput, day: d.day });
      if (r.slots.length || !result) {
        day = d.day;
        result = r;
      }
      if (r.slots.length) break;
    }
  }

  const href = (changes: Record<string, string>) => {
    const query = new URLSearchParams({ pet: petId, vet: vetId, data: day, ...changes });
    for (const [k, v] of [...query]) if (!v) query.delete(k);
    return `/portal/agendar?${query}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agendar consulta"
        description={`Escolha o dia e o horário. Consultas online duram 30 minutos e podem ser marcadas com pelo menos ${link.bookingLeadHours} h de antecedência.`}
        back={{ href: "/portal", label: "Início" }}
      />

      {pets.length === 0 ? (
        <Card><p className="text-slate-700">Você não tem pets ativos nesta clínica. Fale com a recepção.</p></Card>
      ) : (
        <>
          {vets.length > 1 && (
            <section className="space-y-2">
              <h2 className="text-sm font-medium text-slate-700">Veterinário</h2>
              <div className="flex flex-wrap gap-2">
                {[{ id: "", name: "Sem preferência" }, ...vets].map((v) => (
                  <Link
                    key={v.id || "qualquer"}
                    href={href({ vet: v.id })}
                    aria-current={v.id === vetId ? "true" : undefined}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm ring-1 transition",
                      v.id === vetId ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-700 ring-slate-300 hover:ring-teal-400",
                    )}
                  >
                    {v.name}
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-medium text-slate-700">Dia</h2>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
              {days.map((d) => {
                const date = d.day.slice(8, 10);
                const month = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "short" }).format(new Date(`${d.day}T12:00:00Z`)).replace(".", "");
                const content = (
                  <>
                    <span className="text-xs uppercase">{weekdayShort(d.day)}</span>
                    <span className="text-lg font-semibold tabular-nums">{date}</span>
                    <span className="text-xs">{month}</span>
                  </>
                );
                const base = "flex w-16 shrink-0 flex-col items-center rounded-xl py-2 ring-1 transition";
                return d.open ? (
                  <Link
                    key={d.day}
                    href={href({ data: d.day })}
                    aria-current={d.day === day ? "date" : undefined}
                    className={cn(base, d.day === day ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-700 ring-slate-200 hover:ring-teal-400")}
                  >
                    {content}
                  </Link>
                ) : (
                  <span key={d.day} title={d.note ?? "Fechado"} className={cn(base, "bg-slate-100 text-slate-400 ring-slate-100")}>
                    {content}
                  </span>
                );
              })}
            </div>
          </section>

          <Card>
            <h2 className="mb-1 font-semibold">{day ? formatLongDay(day, link.timezone) : "Nenhum dia disponível"}</h2>
            {result?.hours.note && <p className="mb-2 text-sm text-amber-700">{result.hours.note}</p>}
            <BookingForm
              key={`${day}-${vetId}`}
              pets={pets}
              petId={petId}
              vetId={vetId}
              day={day}
              slots={(result?.slots ?? []).map((s) => s.time)}
            />
          </Card>
        </>
      )}
    </div>
  );
}
