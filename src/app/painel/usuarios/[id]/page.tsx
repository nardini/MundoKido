import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { ROLE_LABELS, isClinicRole } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { toggleActive } from "../actions";
import { MemberForm, ResetPasswordForm } from "../forms";

export const metadata: Metadata = { title: "Ficha da equipe" };

const date = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export default async function MemberPage({ params }: PageProps<"/painel/usuarios/[id]">) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const { id } = await params;
  const member = await db.user.findFirst({ where: { id, clinicId: admin.clinicId } });
  if (!member) notFound();
  const isSelf = member.id === admin.id;
  const role = isClinicRole(member.role) ? member.role : "RECEPCAO";

  const text = (value: string | null) => value ?? "";

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title={member.name}
        description={
          <span className="inline-flex items-center gap-2">
            {ROLE_LABELS[role]}
            {member.active ? (
              <Badge className="bg-teal-50 text-teal-700 ring-teal-200">Ativo</Badge>
            ) : (
              <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Desativado</Badge>
            )}
          </span>
        }
        back={{ href: "/painel/usuarios", label: "Equipe" }}
        actions={
          !isSelf && (
            <div className="flex flex-wrap items-center gap-2">
              <ResetPasswordForm userId={member.id} />
              <form action={toggleActive}>
                <input type="hidden" name="userId" value={member.id} />
                <Button type="submit" size="sm" variant={member.active ? "danger" : "secondary"}>
                  {member.active ? "Desativar acesso" : "Reativar acesso"}
                </Button>
              </form>
            </div>
          )
        }
      />
      <Card>
        <MemberForm
          userId={member.id}
          lockRole={isSelf}
          initial={{
            name: member.name,
            email: member.email,
            role,
            cpf: text(member.cpf),
            rg: text(member.rg),
            birthDate: date(member.birthDate),
            phone: text(member.phone),
            crmv: text(member.crmv),
            crmvUf: text(member.crmvUf),
            specialty: text(member.specialty),
            hiredAt: date(member.hiredAt),
            emergencyName: text(member.emergencyName),
            emergencyRelation: text(member.emergencyRelation),
            emergencyPhone: text(member.emergencyPhone),
            zipCode: text(member.zipCode),
            street: text(member.street),
            addressNumber: text(member.addressNumber),
            complement: text(member.complement),
            district: text(member.district),
            city: text(member.city),
            state: text(member.state),
            notes: text(member.notes),
          }}
        />
      </Card>
    </div>
  );
}
