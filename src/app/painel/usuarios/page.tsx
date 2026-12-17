import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { ROLE_LABELS, isClinicRole } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { toggleActive } from "./actions";
import { NewMemberForm, ResetPasswordForm } from "./forms";
import { RoleSelect } from "./role-select";

export const metadata: Metadata = { title: "Equipe" };

export default async function TeamPage() {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const members = await db.user.findMany({
    where: { clinicId: admin.clinicId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, active: true },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Equipe</h1>
        <p className="mt-1 text-slate-600">Gerencie quem acessa o sistema e o que cada pessoa pode fazer.</p>
      </div>

      <Card>
        <h2 className="mb-4 font-semibold">Adicionar pessoa</h2>
        <NewMemberForm />
      </Card>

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
                    <p className="font-medium text-slate-900">{member.name}{isSelf && " (você)"}</p>
                    <p className="text-xs text-slate-500">{member.email}</p>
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
                    {!isSelf && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <ResetPasswordForm userId={member.id} />
                        <form action={toggleActive}>
                          <input type="hidden" name="userId" value={member.id} />
                          <Button type="submit" size="sm" variant={member.active ? "danger" : "secondary"}>
                            {member.active ? "Desativar" : "Reativar"}
                          </Button>
                        </form>
                      </div>
                    )}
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
