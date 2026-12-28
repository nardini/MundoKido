import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarOff, Clock, ExternalLink, Globe } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatBirthDate, todayIn } from "@/lib/dates";
import { WEEKDAY_LABELS, dateOnly, getWeekHours } from "@/lib/hours";
import { requireClinicUser } from "@/lib/session";
import { deleteSpecialDay } from "./actions";
import { BookingSettingsForm, ContactForm, SpecialDayForm, WeekHoursForm } from "./forms";

export const metadata: Metadata = { title: "Horário de funcionamento" };

export default async function HoursPage() {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const today = todayIn(user.timezone);
  const [week, specials, clinic] = await Promise.all([
    getWeekHours(user.clinicId),
    db.specialDay.findMany({ where: { clinicId: user.clinicId, date: { gte: dateOnly(today) } }, orderBy: { date: "asc" } }),
    db.clinic.findUniqueOrThrow({ where: { id: user.clinicId }, select: { slug: true, phone: true, email: true, address: true, onlineBooking: true, bookingLeadHours: true } }),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Horário de funcionamento"
        description="Define os dias e horários de atendimento mostrados na agenda."
        back={{ href: "/painel/agenda", label: "Agenda" }}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><Clock className="size-4 text-teal-600" aria-hidden /> Semana padrão</h2>
          <p className="mb-2 text-sm text-slate-500">Vale para todas as semanas, a não ser nos dias especiais.</p>
          <WeekHoursForm hours={week} />
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-semibold"><CalendarOff className="size-4 text-amber-600" aria-hidden /> Dia especial</h2>
            <p className="mb-4 text-sm text-slate-500">Feriados, folgas ou dias com horário diferente do normal.</p>
            <SpecialDayForm today={today} />
          </Card>

          <Card className="p-0">
            <h2 className="border-b border-slate-100 px-6 py-4 font-semibold">Próximos dias especiais</h2>
            {specials.length === 0 ? (
              <div className="p-6"><EmptyState>Nenhum dia especial cadastrado.</EmptyState></div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {specials.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 px-6 py-3">
                    <div className="w-28">
                      <p className="font-medium tabular-nums">{formatBirthDate(s.date)}</p>
                      <p className="text-xs text-slate-500">{WEEKDAY_LABELS[s.date.getUTCDay()]}</p>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-slate-900">{s.note}</p>
                      {s.open ? (
                        <Badge className="bg-sky-50 text-sky-700 ring-sky-200">{s.opensAt} às {s.closesAt}</Badge>
                      ) : (
                        <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Fechado</Badge>
                      )}
                    </div>
                    <form action={deleteSpecialDay}>
                      <input type="hidden" name="id" value={s.id} />
                      <Button type="submit" variant="ghost" size="sm">Remover</Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><Globe className="size-4 text-teal-600" aria-hidden /> Página pública da clínica</h2>
            <p className="text-sm text-slate-500">Mostra o horário, os dias especiais e este contato para os tutores.</p>
          </div>
          <Link href={`/clinica/${clinic.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
            Ver página <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </div>
        <ContactForm initial={{ phone: clinic.phone ?? "", email: clinic.email ?? "", address: clinic.address ?? "" }} />
      </Card>
      <Card>
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><CalendarCheck className="size-4 text-teal-600" aria-hidden /> Agendamento online</h2>
        <p className="mb-4 text-sm text-slate-500">
          No portal do tutor, os horários livres seguem o horário de funcionamento e a agenda dos veterinários. Consultas marcadas
          pelo portal duram 30 minutos e aparecem na agenda com a etiqueta &quot;Online&quot;. Para convidar um tutor, abra a ficha dele.
        </p>
        <BookingSettingsForm initial={{ onlineBooking: clinic.onlineBooking, bookingLeadHours: clinic.bookingLeadHours }} />
      </Card>
    </div>
  );
}
