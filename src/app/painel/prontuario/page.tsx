import type { Metadata } from "next";
import { SpeciesIcon } from "@/components/species-icon";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { buttonClasses } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { requireClinicUser } from "@/lib/session";

export const metadata: Metadata = { title: "Prontuário" };

export default async function RecordsPage({ searchParams }: PageProps<"/painel/prontuario">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  const records = await db.medicalRecord.findMany({
    where: {
      clinicId: user.clinicId,
      ...(query && {
        OR: [
          { pet: { name: { contains: query, mode: "insensitive" } } },
          { pet: { tutor: { name: { contains: query, mode: "insensitive" } } } },
          { diagnosis: { contains: query, mode: "insensitive" } },
        ],
      }),
    },
    orderBy: { date: "desc" },
    take: 50,
    include: {
      pet: { select: { name: true, species: true, tutor: { select: { name: true } } } },
      vet: { select: { name: true } },
      _count: { select: { administrations: true } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prontuário"
        description="Últimos atendimentos da clínica. Para registrar um novo, abra a ficha do pet ou use o botão Atender na agenda."
      />
      <form className="flex max-w-xl gap-2" role="search">
        <Input name="q" defaultValue={query} placeholder="Buscar por pet, tutor ou diagnóstico..." aria-label="Buscar" />
        <button type="submit" className={buttonClasses("secondary")}>Buscar</button>
      </form>
      {records.length === 0 ? (
        <EmptyState>{query ? `Nada encontrado para "${query}".` : "Nenhum atendimento registrado ainda."}</EmptyState>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {records.map((r) => (
            <Link key={r.id} href={`/painel/prontuario/${r.id}`} className="block px-6 py-4 hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-medium text-slate-900">
                  <SpeciesIcon species={r.pet.species} className="text-slate-500" />
                  {r.pet.name} <span className="font-normal text-slate-500">· {r.pet.tutor.name}</span>
                </p>
                <p className="text-xs text-slate-500">{formatDateTime(r.date, user.timezone)} · {r.vet.name}</p>
              </div>
              <p className="mt-1 line-clamp-1 text-sm text-slate-600">{r.diagnosis ?? r.complaint}</p>
              {r._count.administrations > 0 && (
                <p className="mt-1 text-xs text-violet-700">
                  {r._count.administrations} {r._count.administrations === 1 ? "medicamento aplicado" : "medicamentos aplicados"}
                </p>
              )}
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
