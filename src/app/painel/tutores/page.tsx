import type { Metadata } from "next";
import { SpeciesIcon } from "@/components/species-icon";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { db } from "@/lib/db";
import { requireClinicUser } from "@/lib/session";

export const metadata: Metadata = { title: "Tutores e pets" };

export default async function TutorsPage({ searchParams }: PageProps<"/painel/tutores">) {
  const user = await requireClinicUser();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  const tutors = await db.tutor.findMany({
    where: {
      clinicId: user.clinicId,
      ...(query && {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { phone: { contains: query } },
          { cpf: { contains: query } },
          { email: { contains: query, mode: "insensitive" } },
          { pets: { some: { name: { contains: query, mode: "insensitive" } } } },
        ],
      }),
    },
    orderBy: { name: "asc" },
    take: 100,
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      pets: { select: { id: true, name: true, species: true, active: true }, orderBy: { name: "asc" } },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tutores e pets"
        description="Busque pelo nome do tutor, do pet, telefone ou CPF."
        actions={
          <Link href="/painel/tutores/novo" className={buttonClasses("primary")}>
            <Plus className="size-4" aria-hidden /> Novo tutor
          </Link>
        }
      />

      <form className="flex max-w-xl gap-2" role="search">
        <Input name="q" defaultValue={query} placeholder="Buscar tutor ou pet..." aria-label="Buscar" />
        <button type="submit" className={buttonClasses("secondary")}>
          <Search className="size-4" aria-hidden /> Buscar
        </button>
      </form>

      {tutors.length === 0 ? (
        <EmptyState>
          {query ? `Nada encontrado para "${query}".` : "Nenhum tutor cadastrado ainda. Comece pelo botão Novo tutor."}
        </EmptyState>
      ) : (
        <Card className="divide-y divide-slate-100 p-0">
          {tutors.map((tutor) => (
            <div key={tutor.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div>
                <Link href={`/painel/tutores/${tutor.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                  {tutor.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {tutor.phone}
                  {tutor.email && ` · ${tutor.email}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {tutor.pets.length === 0 && <span className="text-xs text-slate-400">Sem pets</span>}
                {tutor.pets.map((pet) => (
                  <Link
                    key={pet.id}
                    href={`/painel/pets/${pet.id}`}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${
                      pet.active ? "bg-teal-50 text-teal-800 ring-teal-200 hover:bg-teal-100" : "bg-slate-50 text-slate-400 ring-slate-200"
                    }`}
                  >
                    <SpeciesIcon species={pet.species} className="size-3.5" />
                    {pet.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
