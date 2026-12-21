import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/page-header";
import { SpeciesIcon } from "@/components/species-icon";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge, formatDate, formatTime } from "@/lib/dates";
import { SPECIES_LABELS, STATUS_LABELS, STATUS_STYLES } from "@/lib/labels";
import { requirePortalUser } from "@/lib/portal";
import { cancelOnline } from "./actions";

export const metadata: Metadata = { title: "Portal do tutor" };

const NOTICES: Record<string, { text: string; tone: "ok" | "error" }> = {
  bemvindo: { text: "Pronto! Seu acesso ao portal foi criado.", tone: "ok" },
  marcada: { text: "Consulta marcada. A clínica pode entrar em contato para confirmar.", tone: "ok" },
  desmarcada: { text: "Consulta desmarcada.", tone: "ok" },
  consulta: { text: "Consulta não encontrada.", tone: "error" },
  prazo: { text: "Já passou do prazo para desmarcar pelo portal. Ligue para a clínica.", tone: "error" },
};

function weekdayShort(date: Date, tz: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, weekday: "short" }).format(date).replace(".", "");
}

export default async function PortalHome({ searchParams }: PageProps<"/portal">) {
  const user = await requirePortalUser();
  const params = await searchParams;
  const noticeKey = ["bemvindo", "marcada", "desmarcada"].find((k) => params[k]) ?? (typeof params.erro === "string" ? params.erro : null);
  const notice = noticeKey ? NOTICES[noticeKey] : null;
  const link = user.current;

  if (!link) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Olá, {user.name.split(" ")[0]}</h1>
        <EmptyState>
          Sua conta não está ligada a nenhuma clínica no momento. Peça um novo convite para a clínica onde seu pet é atendido.
        </EmptyState>
      </div>
    );
  }

  const tz = link.timezone;
  const now = new Date().getTime();
  const [pets, upcoming] = await Promise.all([
    db.pet.findMany({
      where: { clinicId: link.clinicId, tutorId: link.tutorId },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { medicalRecords: { orderBy: { date: "desc" }, take: 1, select: { date: true } } },
    }),
    db.appointment.findMany({
      where: {
        clinicId: link.clinicId,
        pet: { tutorId: link.tutorId },
        status: { in: ["AGENDADA", "CONFIRMADA"] },
        startsAt: { gte: new Date(now - 60 * 60_000) },
      },
      orderBy: { startsAt: "asc" },
      include: { pet: { select: { name: true, species: true } }, vet: { select: { name: true } } },
    }),
  ]);
  const cancelLimit = now + link.bookingLeadHours * 3_600_000;
  const canBook = link.onlineBooking && pets.some((p) => p.active);

  return (
    <div className="space-y-8">
      {notice && (
        <p
          role={notice.tone === "ok" ? "status" : "alert"}
          className={notice.tone === "ok" ? "rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800" : "rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"}
        >
          {notice.text}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Olá, {link.tutorName.split(" ")[0]}</h1>
          <p className="mt-1 text-slate-600">Acompanhe seus pets na {link.clinicName}.</p>
        </div>
        {canBook && (
          <Link href="/portal/agendar" className={buttonClasses("primary")}>
            <CalendarPlus className="size-4" aria-hidden /> Agendar consulta
          </Link>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Próximas consultas</h2>
        {upcoming.length === 0 ? (
          <EmptyState>
            Nenhuma consulta marcada.
            {!link.onlineBooking && " Para marcar, fale com a clínica."}
          </EmptyState>
        ) : (
          <Card className="divide-y divide-slate-100 p-0">
            {upcoming.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                <div className="w-20 shrink-0 text-center">
                  <p className="text-xs text-slate-500 uppercase">{weekdayShort(a.startsAt, tz)}</p>
                  <p className="text-lg font-semibold tabular-nums">{formatDate(a.startsAt, tz).slice(0, 5)}</p>
                  <p className="text-sm tabular-nums text-slate-600">{formatTime(a.startsAt, tz)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium text-slate-900">
                    <SpeciesIcon species={a.pet.species} className="size-4 text-slate-500" /> {a.pet.name}
                  </p>
                  <p className="text-sm text-slate-600">{a.reason} · {a.vet.name}</p>
                </div>
                <Badge className={STATUS_STYLES[a.status]}>{STATUS_LABELS[a.status]}</Badge>
                {a.startsAt.getTime() > cancelLimit ? (
                  <form action={cancelOnline}>
                    <input type="hidden" name="appointmentId" value={a.id} />
                    <Button type="submit" variant="ghost" size="sm">Desmarcar</Button>
                  </form>
                ) : (
                  <span className="text-xs text-slate-400">Para desmarcar, ligue</span>
                )}
              </div>
            ))}
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Meus pets</h2>
        {pets.length === 0 ? (
          <EmptyState>Nenhum pet cadastrado ainda. A clínica cadastra no primeiro atendimento.</EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {pets.map((pet) => (
              <Link
                key={pet.id}
                href={`/portal/pets/${pet.id}`}
                className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-teal-300"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
                  <SpeciesIcon species={pet.species} className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold text-slate-900">
                    {pet.name}
                    {!pet.active && <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Inativo</Badge>}
                  </p>
                  <p className="text-sm text-slate-600">
                    {[SPECIES_LABELS[pet.species], pet.breed, pet.birthDate && formatAge(pet.birthDate)].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {pet.medicalRecords[0] ? `Último atendimento em ${formatDate(pet.medicalRecords[0].date, tz)}` : "Nenhum atendimento ainda"}
                  </p>
                </div>
                <ChevronRight className="size-5 text-slate-300 transition group-hover:text-teal-600" aria-hidden />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
