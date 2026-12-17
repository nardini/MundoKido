import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Phone } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge } from "@/lib/dates";
import { SEX_LABELS, SPECIES_LABELS } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { PetForm, Reveal, TutorForm } from "../forms";

export const metadata: Metadata = { title: "Tutor" };

export default async function TutorPage({ params, searchParams }: PageProps<"/painel/tutores/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const { novo } = await searchParams;

  const tutor = await db.tutor.findFirst({
    where: { id, clinicId: user.clinicId },
    include: { pets: { orderBy: [{ active: "desc" }, { name: "asc" }] } },
  });
  if (!tutor) notFound();

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={tutor.name} description="Tutor" back={{ href: "/painel/tutores", label: "Tutores e pets" }} />

      {novo && (
        <p role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800">
          Tutor cadastrado. Agora cadastre os pets abaixo.
        </p>
      )}

      <Card className="space-y-4">
        <div className="grid gap-3 text-sm text-slate-700 sm:grid-cols-3">
          <p className="flex items-center gap-2"><Phone className="size-4 text-slate-400" aria-hidden /> {tutor.phone}</p>
          {tutor.email && <p className="flex items-center gap-2"><Mail className="size-4 text-slate-400" aria-hidden /> {tutor.email}</p>}
          {tutor.address && <p className="flex items-center gap-2"><MapPin className="size-4 text-slate-400" aria-hidden /> {tutor.address}</p>}
        </div>
        {tutor.cpf && <p className="text-sm text-slate-500">CPF: {tutor.cpf}</p>}
        {tutor.notes && <p className="text-sm text-slate-600">{tutor.notes}</p>}
        <Reveal label="Editar dados do tutor">
          <TutorForm
            tutorId={tutor.id}
            initial={{
              name: tutor.name,
              phone: tutor.phone,
              email: tutor.email ?? "",
              cpf: tutor.cpf ?? "",
              address: tutor.address ?? "",
              notes: tutor.notes ?? "",
            }}
          />
        </Reveal>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pets</h2>
        {tutor.pets.length === 0 ? (
          <EmptyState>Nenhum pet cadastrado para este tutor.</EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {tutor.pets.map((pet) => (
              <Link
                key={pet.id}
                href={`/painel/pets/${pet.id}`}
                className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:ring-teal-300"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-900">{pet.name}</p>
                  {!pet.active && <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Inativo</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {SPECIES_LABELS[pet.species]}
                  {pet.breed && ` · ${pet.breed}`} · {SEX_LABELS[pet.sex]}
                  {pet.birthDate && ` · ${formatAge(pet.birthDate)}`}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <Card>
        <h2 className="mb-4 font-semibold">Cadastrar pet</h2>
        <PetForm tutorId={tutor.id} />
      </Card>
    </div>
  );
}
