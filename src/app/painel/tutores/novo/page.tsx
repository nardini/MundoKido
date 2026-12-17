import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { requireClinicUser } from "@/lib/session";
import { TutorForm } from "../forms";

export const metadata: Metadata = { title: "Novo tutor" };

export default async function NewTutorPage() {
  await requireClinicUser();
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Novo tutor"
        description="Depois de salvar, você já pode cadastrar os pets dele."
        back={{ href: "/painel/tutores", label: "Tutores e pets" }}
      />
      <Card>
        <TutorForm />
      </Card>
    </div>
  );
}
