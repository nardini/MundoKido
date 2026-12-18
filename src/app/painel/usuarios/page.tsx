import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Card } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { db } from "@/lib/db";
import { ROLE_LABELS, isClinicRole } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { toggleActive } from "./actions";
import { ResetPasswordForm } from "./forms";
import { RoleSelect } from "./role-select";

export const metadata: Metadata = { title: "Equipe" };

export default async function TeamPage({ searchParams }: PageProps<"/painel/usuarios">) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const { criado } = await searchParams;
  const members = await db.user.findMany({
    where: { clinicId: admin.clinicId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, active: true, phone: true, crmv: true, crmvUf: true, specialty: true, cpf: true },
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Equipe"
        description="Gerencie quem acessa o sistema, o que cada pessoa pode fazer e a ficha de cada uma."
        actions={
          <Link href="/painel/usuarios/novo" className={buttonClasses("primary")}>
            <Plus className="size-4" aria-hidden /> Adicionar pessoa
          </Link>
        }
      />
      {criado && <p role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800">Pessoa adicionada à equipe.</p>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3 font-medium">Nome</th>
              <th className="px-6 py-3 font-medium">Perfil</th>
              <th className="px-6 py-3 font-medium">Situação</th>
              <th className="px-6 py-3 font-medium"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((member) => {
              const isSelf = member.id === admin.id;
              const role = isClinicRole(member.role) ? member.role : "RECEPCAO";
              return (
                <tr key={member.id} className={member.active ? "" : "bg-slate-50 text-slate-500"}>
                  <td className="px-6 py-4">
                    <Link href={`/painel/usuarios/${member.id}`} className="font-medium text-slate-900 hover:text-teal-700">
                      {member.name}{isSelf && " (você)"}
                    </Link>
                    <p className="text-xs text-slate-500">{[member.email, member.phone].filter(Boolean).join(" · ")}</p>
                    {(member.crmv || member.specialty) && (
                      <p className="text-xs text-slate-500">
                        {[member.crmv && `CRMV-${member.crmvUf ?? ""} ${member.crmv}`, member.specialty].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {!member.cpf && <p className="text-xs text-amber-700">Ficha incompleta</p>}
                  </td>
                  <td className="px-6 py-4">
                    {isSelf ? ROLE_LABELS[role] : <RoleSelect userId={member.id} role={role} />}
                  </td>
                  <td className="px-6 py-4">
                    {member.active ? (
                      <Badge className="bg-teal-50 text-teal-700 ring-teal-200">Ativo</Badge>
                    ) : (
                      <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Desativado</Badge>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Link href={`/painel/usuarios/${member.id}`} className={buttonClasses("secondary", "sm")}>Editar</Link>
                    {!isSelf && (
                      <>
                        <ResetPasswordForm userId={member.id} />
                        <form action={toggleActive}>
                          <input type="hidden" name="userId" value={member.id} />
                          <Button type="submit" size="sm" variant={member.active ? "danger" : "secondary"}>
                            {member.active ? "Desativar" : "Reativar"}
                          </Button>
                        </form>
                      </>
                    )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
