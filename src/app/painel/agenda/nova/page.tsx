import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { isDateInput, todayIn } from "@/lib/dates";
import { SPECIES_LABELS } from "@/lib/labels";
import { getFormHours } from "@/lib/hours";
import { requireClinicUser } from "@/lib/session";
import { AppointmentForm } from "../appointment-form";
import { listPetOptions, listVets } from "../data";

export const metadata: Metadata = { title: "Marcar consulta" };

export default async function NewAppointmentPage({ searchParams }: PageProps<"/painel/agenda/nova">) {
  const user = await requireClinicUser();
  const { pet, data } = await searchParams;
  const today = todayIn(user.timezone);
  const [pets, vets, hours] = await Promise.all([listPetOptions(user.clinicId), listVets(user.clinicId), getFormHours(user.clinicId, today)]);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Marcar consulta" back={{ href: "/painel/agenda", label: "Agenda" }} />
      <Card>
        {pets.length === 0 ? (
          <p className="text-sm text-slate-600">Cadastre um tutor e um pet antes de marcar consultas.</p>
        ) : (
          <AppointmentForm
            pets={pets.map((p) => ({ id: p.id, label: `${p.name} (${SPECIES_LABELS[p.species]}) · ${p.tutor.name}` }))}
            vets={vets.map((v) => ({ id: v.id, label: v.name }))}
            hours={hours}
            today={today}
            initial={{
              petId: typeof pet === "string" ? pet : undefined,
              startsAt: isDateInput(data) ? `${data}T09:00` : undefined,
            }}
          />
        )}
      </Card>
    </div>
  );
}
