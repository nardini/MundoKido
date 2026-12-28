import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { SpeciesIcon } from "@/components/species-icon";
import { formatBirthDate } from "@/lib/dates";
import { requireClinicUser } from "@/lib/session";
import { BOOSTER_WARNING_DAYS, dueBoosters, type DueBooster } from "@/lib/vaccines";
import { cn } from "@/lib/utils";
import { BoosterBadge } from "./booster-badge";

export const metadata: Metadata = { title: "Reforços de vacina" };

const RANGES = [7, 30, 60] as const;

export default async function BoostersPage({ searchParams }: PageProps<"/painel/vacinas">) {
  const user = await requireClinicUser();
  const { dias } = await searchParams;
  const within = RANGES.find((r) => String(r) === dias) ?? BOOSTER_WARNING_DAYS;
  const boosters = await dueBoosters(user.clinicId, user.timezone, within);
  const overdue = boosters.filter((b) => b.days < 0);
  const upcoming = boosters.filter((b) => b.days >= 0);

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Reforços de vacina"
        description="Pets com reforço atrasado ou chegando. Ligue para o tutor e agende a vacinação."
      />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-500">Mostrar os próximos:</span>
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/painel/vacinas?dias=${r}`}
            className={cn(
              "rounded-full px-3 py-1 ring-1",
              r === within ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50",
            )}
          >
            {r} dias
          </Link>
        ))}
      </div>
      <BoosterList title={`Atrasados (${overdue.length})`} items={overdue} empty="Nenhum reforço atrasado." />
      <BoosterList title={`Nos próximos ${within} dias (${upcoming.length})`} items={upcoming} empty="Nenhum reforço nesse período." />
    </div>
  );
}

function BoosterList({ title, items, empty }: { title: string; items: DueBooster[]; empty: string }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {items.length === 0 ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Pet</th>
                <th className="px-3 py-3 font-medium">Tutor</th>
                <th className="px-3 py-3 font-medium">Vacina</th>
                <th className="px-3 py-3 font-medium">Reforço</th>
                <th className="px-5 py-3"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((b) => (
                <tr key={b.id}>
                  <td className="px-5 py-3">
                    <Link href={`/painel/pets/${b.pet.id}#vacinas`} className="inline-flex items-center gap-2 font-medium text-slate-900 hover:text-teal-700">
                      <SpeciesIcon species={b.pet.species} className="size-4 text-slate-400" />
                      {b.pet.name}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <Link href={`/painel/tutores/${b.pet.tutor.id}`} className="hover:text-teal-700">{b.pet.tutor.name}</Link>
                    <p className="text-xs text-slate-500">{b.pet.tutor.phone}</p>
                  </td>
                  <td className="px-3 py-3">{b.name}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="whitespace-nowrap">{formatBirthDate(b.nextDoseAt)}</span>
                      <BoosterBadge status={b.days < 0 ? "ATRASADO" : "PROXIMO"} days={b.days} />
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/painel/agenda/nova?pet=${b.pet.id}`} className="inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap text-teal-700 hover:underline">
                      <CalendarPlus className="size-4" aria-hidden /> Agendar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}
