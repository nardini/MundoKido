import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { requireClinicUser } from "@/lib/session";
import { MemberForm } from "../forms";

export const metadata: Metadata = { title: "Adicionar pessoa" };

export default async function NewMemberPage() {
  await requireClinicUser(["ADMIN_CLINICA"]);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Adicionar pessoa"
        description="A pessoa entra com o e-mail e a senha provisória, que pode ser trocada depois."
        back={{ href: "/painel/usuarios", label: "Equipe" }}
      />
      <Card>
        <MemberForm />
      </Card>
    </div>
  );
}
