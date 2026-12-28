import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe, Mail, MapPin, Phone } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatAge, formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/finance-labels";
import { tutorBalance } from "@/lib/finance-queries";
import { buttonClasses } from "@/components/ui/button";
import { ChargeBadge } from "../../financeiro/charge-badge";
import { SEX_LABELS, SPECIES_LABELS } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { PortalInvite } from "../portal-access";
import { revokePortalAccess } from "../portal-actions";
import { PetForm, Reveal, TutorForm } from "../forms";

export const metadata: Metadata = { title: "Tutor" };

export default async function TutorPage({ params, searchParams }: PageProps<"/painel/tutores/[id]">) {
  const user = await requireClinicUser();
  const { id } = await params;
  const { novo } = await searchParams;

  const tutor = await db.tutor.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      pets: { orderBy: [{ active: "desc" }, { name: "asc" }] },
      portalUser: { select: { email: true, sessions: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } },
      invites: { where: { usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!tutor) notFound();
  const pendingInvite = tutor.invites[0];
  const canRevoke = user.role === "ADMIN_CLINICA" || user.role === "RECEPCAO";

  const seesFinance = user.role === "ADMIN_CLINICA" || user.role === "RECEPCAO";
  const charges = seesFinance
    ? await db.charge.findMany({
        where: { clinicId: user.clinicId, tutorId: tutor.id, status: { not: "CANCELADA" } },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { pet: { select: { name: true } } },
      })
    : [];
  const balance = seesFinance ? await tutorBalance(user.clinicId, tutor.id) : 0;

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
              zipCode: tutor.zipCode ?? "",
              // Cadastros antigos só têm o endereço em uma linha: ele vai para o campo Rua.
              street: tutor.street ?? (tutor.zipCode || tutor.city ? "" : (tutor.address ?? "")),
              addressNumber: tutor.addressNumber ?? "",
              complement: tutor.complement ?? "",
              district: tutor.district ?? "",
              city: tutor.city ?? "",
              state: tutor.state ?? "",
              notes: tutor.notes ?? "",
            }}
          />
        </Reveal>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Globe className="size-4 text-teal-600" aria-hidden /> Portal do tutor</h2>
          <p className="text-sm text-slate-500">
            No portal o tutor vê o histórico dos pets e marca consultas online.
          </p>
        </div>
        {tutor.portalUser ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-700">
              <Badge className="mr-2 bg-emerald-50 text-emerald-700 ring-emerald-200">Ativo</Badge>
              Entra com <span className="font-medium">{tutor.portalUser.email}</span>
              {tutor.portalUser.sessions[0] && (
                <span className="text-slate-500"> · último acesso em {formatDate(tutor.portalUser.sessions[0].createdAt, user.timezone)}</span>
              )}
            </p>
            {canRevoke && (
              <form action={revokePortalAccess}>
                <input type="hidden" name="tutorId" value={tutor.id} />
                <Button type="submit" variant="danger" size="sm">Desligar acesso</Button>
              </form>
            )}
          </div>
        ) : (
          <PortalInvite
            tutorId={tutor.id}
            tutorName={tutor.name}
            phone={tutor.phone}
            clinicName={user.clinicName}
            pending={
              pendingInvite
                ? { createdAt: formatDate(pendingInvite.createdAt, user.timezone), expiresAt: formatDate(pendingInvite.expiresAt, user.timezone) }
                : null
            }
          />
        )}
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

      {seesFinance && (
        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="font-semibold">Financeiro</h2>
              <p className={balance > 0 ? "text-sm font-medium text-amber-700" : "text-sm text-slate-500"}>
                {balance > 0 ? `Saldo devedor: ${formatMoney(balance)}` : "Nada em aberto"}
              </p>
            </div>
            <Link href={`/painel/financeiro/cobrancas/nova?tutor=${tutor.id}`} className={buttonClasses("secondary", "sm")}>Nova cobrança</Link>
          </div>
          {charges.length === 0 ? (
            <p className="px-6 py-4 text-sm text-slate-500">Nenhuma cobrança ainda.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {charges.map((c) => (
                <li key={c.id}>
                  <Link href={`/painel/financeiro/cobrancas/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 hover:bg-slate-50">
                    <span>
                      <span className="font-medium">#{c.number}</span> · {formatDate(c.createdAt, user.timezone)}
                      {c.pet && <> · {c.pet.name}</>}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="tabular-nums">{formatMoney(c.total)}</span>
                      <ChargeBadge status={c.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <h2 className="mb-4 font-semibold">Cadastrar pet</h2>
        <PetForm tutorId={tutor.id} />
      </Card>
    </div>
  );
}
