import type { Metadata } from "next";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireSystemAdmin } from "@/lib/session";
import { toggleClinicActive } from "./actions";
import { NewClinicForm } from "./new-clinic-form";

export const metadata: Metadata = { title: "Clínicas" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

export default async function ClinicsPage() {
  await requireSystemAdmin();
  const clinics = await db.clinic.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      active: true,
      createdAt: true,
      _count: { select: { users: { where: { active: true } } } },
      users: { where: { role: "ADMIN_CLINICA" }, select: { name: true, email: true }, take: 1, orderBy: { createdAt: "asc" } },
    },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Clínicas</h1>
        <p className="mt-1 text-slate-600">Cadastre clínicas novas e controle o acesso de cada uma.</p>
      </div>

      <Card>
        <h2 className="mb-4 font-semibold">Cadastrar clínica</h2>
        <NewClinicForm />
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3 font-medium">Clínica</th>
              <th className="px-6 py-3 font-medium">Admin da clínica</th>
              <th className="px-6 py-3 font-medium">Equipe</th>
              <th className="px-6 py-3 font-medium">Situação</th>
              <th className="px-6 py-3 font-medium"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {clinics.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-slate-500">Nenhuma clínica cadastrada ainda.</td>
              </tr>
            )}
            {clinics.map((clinic) => {
              const admin = clinic.users[0];
              return (
                <tr key={clinic.id} className={clinic.active ? "" : "bg-slate-50 text-slate-500"}>
                  <td className="px-6 py-4">
                    <p className="font-medium text-slate-900">{clinic.name}</p>
                    <p className="text-xs text-slate-500">Desde {dateFormat.format(clinic.createdAt)}</p>
                  </td>
                  <td className="px-6 py-4">
                    {admin ? (
                      <>
                        <p>{admin.name}</p>
                        <p className="text-xs text-slate-500">{admin.email}</p>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-6 py-4">{clinic._count.users}</td>
                  <td className="px-6 py-4">
                    {clinic.active ? (
                      <Badge className="bg-teal-50 text-teal-700 ring-teal-200">Ativa</Badge>
                    ) : (
                      <Badge className="bg-slate-100 text-slate-600 ring-slate-200">Suspensa</Badge>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <form action={toggleClinicActive}>
                      <input type="hidden" name="clinicId" value={clinic.id} />
                      <Button type="submit" size="sm" variant={clinic.active ? "danger" : "secondary"}>
                        {clinic.active ? "Suspender" : "Reativar"}
                      </Button>
                    </form>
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
