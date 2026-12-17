import type { Metadata } from "next";
import { Building2, CalendarDays, PackageSearch, PawPrint, UserCog, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Painel" };

type Stat = { label: string; value: string; icon: typeof Users; hint: string };

export default async function DashboardPage({ searchParams }: PageProps<"/painel">) {
  const user = await requireUser();
  const { erro } = await searchParams;

  let subtitle: string;
  let stats: Stat[];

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
    const teamCount = await db.user.count({ where: { clinicId: user.clinicId, active: true } });
    subtitle = `Este é o resumo da ${user.clinicName}.`;
    stats = [
      { label: "Consultas hoje", value: "—", icon: CalendarDays, hint: "Disponível no próximo módulo" },
      { label: "Pets cadastrados", value: "—", icon: PawPrint, hint: "Disponível no próximo módulo" },
      { label: "Itens com estoque baixo", value: "—", icon: PackageSearch, hint: "Disponível no próximo módulo" },
      { label: "Pessoas na equipe", value: String(teamCount), icon: UserCog, hint: "Usuários ativos" },
    ];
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
    </div>
  );
}
