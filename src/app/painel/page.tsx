import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Building2, CalendarDays, PawPrint, Stethoscope, Syringe, UserCog, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { dayRange, formatTime, todayIn } from "@/lib/dates";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/labels";
import { stockAlerts, stockSummary } from "@/lib/stock";
import { dueBoosters } from "@/lib/vaccines";
import { AdminPanel } from "./admin-panel";
import { Badge } from "@/components/ui/card";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Painel" };

type Stat = { label: string; value: string; icon: typeof Users; hint: string };

export default async function DashboardPage({ searchParams }: PageProps<"/painel">) {
  const user = await requireUser();
  const { erro } = await searchParams;

  let subtitle: string;
  let stats: Stat[];
  let upcoming: {
    id: string;
    startsAt: Date;
    status: "AGENDADA" | "CONFIRMADA" | "CONCLUIDA" | "CANCELADA" | "FALTOU";
    reason: string;
    pet: { name: string };
    vet: { name: string };
  }[] = [];
  let tz: string | undefined;
  let alerts: ReturnType<typeof stockAlerts> | null = null;
  let boosters: { overdue: number; week: number } | null = null;

  if (user.role === "ADMIN_SISTEMA") {
    const [clinics, activeClinics, users] = await Promise.all([
      db.clinic.count(),
      db.clinic.count({ where: { active: true } }),
      db.user.count({ where: { clinicId: { not: null }, active: true } }),
    ]);
    subtitle = "Este é o resumo de todas as clínicas do Vet Clin.";
    stats = [
      { label: "Clínicas cadastradas", value: String(clinics), icon: Building2, hint: `${activeClinics} com acesso ativo` },
      { label: "Usuários nas clínicas", value: String(users), icon: Users, hint: "Usuários ativos" },
    ];
  } else {
    const { start, end } = dayRange(todayIn(user.timezone), user.timezone);
    const monthStart = new Date(start);
    monthStart.setUTCDate(1);
    const [todayCount, petCount, recordsThisMonth, teamCount] = await Promise.all([
      db.appointment.count({ where: { clinicId: user.clinicId, startsAt: { gte: start, lt: end }, status: { not: "CANCELADA" } } }),
      db.pet.count({ where: { clinicId: user.clinicId, active: true } }),
      db.medicalRecord.count({ where: { clinicId: user.clinicId, date: { gte: monthStart } } }),
      db.user.count({ where: { clinicId: user.clinicId, active: true } }),
    ]);
    subtitle = `Este é o resumo da ${user.clinicName}.`;
    stats = [
      { label: "Consultas hoje", value: String(todayCount), icon: CalendarDays, hint: "Sem contar as canceladas" },
      { label: "Pets ativos", value: String(petCount), icon: PawPrint, hint: "Cadastrados na clínica" },
      { label: "Atendimentos no mês", value: String(recordsThisMonth), icon: Stethoscope, hint: "Registrados no prontuário" },
      { label: "Pessoas na equipe", value: String(teamCount), icon: UserCog, hint: "Usuários ativos" },
    ];
    upcoming = await db.appointment.findMany({
      where: {
        clinicId: user.clinicId,
        startsAt: { gte: start, lt: end },
        status: { in: ["AGENDADA", "CONFIRMADA"] },
        ...(user.role === "VETERINARIO" && { vetId: user.id }),
      },
      orderBy: { startsAt: "asc" },
      take: 8,
      select: { id: true, startsAt: true, status: true, reason: true, pet: { select: { name: true } }, vet: { select: { name: true } } },
    });
    tz = user.timezone;
    const [summary, due] = await Promise.all([stockSummary(user.clinicId), dueBoosters(user.clinicId, user.timezone, 7)]);
    alerts = stockAlerts(summary);
    boosters = { overdue: due.filter((b) => b.days < 0).length, week: due.filter((b) => b.days >= 0).length };
  }

  return (
    <div className="space-y-8">
      {erro === "sem-permissao" && (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          Seu perfil não tem acesso a essa área.
        </p>
      )}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Olá, {user.name.split(" ")[0]}!</h1>
        <p className="mt-1 text-slate-600">{subtitle}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, hint }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-600">{label}</p>
              <Icon className="size-5 text-teal-600" aria-hidden />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
            <p className="mt-1 text-xs text-slate-500">{hint}</p>
          </Card>
        ))}
      </div>
      {alerts && (alerts.low.length > 0 || alerts.expiring.length > 0 || alerts.expired.length > 0) && (
        <Card className="space-y-2 bg-amber-50/60 ring-amber-200">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-amber-900">
              <AlertTriangle className="size-5" aria-hidden /> Estoque pede atenção
            </h2>
            <Link href="/painel/estoque" className="text-sm font-medium text-teal-700 hover:underline">Abrir estoque</Link>
          </div>
          <ul className="space-y-1 text-sm text-amber-900">
            {alerts.low.length > 0 && <li>Estoque baixo ou zerado: {alerts.low.map((i) => i.name).join(", ")}</li>}
            {alerts.expiring.length > 0 && <li>Vencendo em breve: {alerts.expiring.map((i) => i.name).join(", ")}</li>}
            {alerts.expired.length > 0 && <li>Com lote vencido: {alerts.expired.map((i) => i.name).join(", ")}</li>}
          </ul>
        </Card>
      )}
      {boosters && (boosters.overdue > 0 || boosters.week > 0) && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-sky-50/60 ring-sky-200">
          <p className="flex items-center gap-2 text-sm text-sky-900">
            <Syringe className="size-5" aria-hidden />
            <span>
              <strong>Reforços de vacina:</strong>{" "}
              {[
                boosters.overdue > 0 && `${boosters.overdue} ${boosters.overdue === 1 ? "atrasado" : "atrasados"}`,
                boosters.week > 0 && `${boosters.week} nos próximos 7 dias`,
              ]
                .filter(Boolean)
                .join(" e ")}
              .
            </span>
          </p>
          <Link href="/painel/vacinas" className="text-sm font-medium text-teal-700 hover:underline">Ver lista para ligar</Link>
        </Card>
      )}
      {user.role !== "ADMIN_SISTEMA" && (
        <Card className="p-0">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="font-semibold">{user.role === "VETERINARIO" ? "Suas próximas consultas hoje" : "Próximas consultas hoje"}</h2>
            <Link href="/painel/agenda" className="text-sm font-medium text-teal-700 hover:underline">Abrir agenda</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="px-6 py-6 text-sm text-slate-500">Nenhuma consulta pendente para hoje.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((a) => (
                <li key={a.id}>
                  <Link href={`/painel/agenda/${a.id}`} className="flex items-center gap-4 px-6 py-3 text-sm hover:bg-slate-50">
                    <span className="w-12 font-semibold tabular-nums">{formatTime(a.startsAt, tz)}</span>
                    <span className="flex-1">
                      <span className="font-medium">{a.pet.name}</span> · {a.reason}
                      <span className="text-slate-500"> · {a.vet.name}</span>
                    </span>
                    <Badge className={STATUS_STYLES[a.status]}>{STATUS_LABELS[a.status]}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {user.role === "ADMIN_CLINICA" && <AdminPanel clinicId={user.clinicId} timezone={user.timezone} today={todayIn(user.timezone)} />}
    </div>
  );
}
