import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PawPrint } from "lucide-react";
import { db } from "@/lib/db";
import { formatAge, formatDate } from "@/lib/dates";
import { formatCpf } from "@/lib/documents";
import { ROUTE_LABELS, SEX_LABELS, SPECIES_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { PrintBar } from "@/components/print-bar";
import { registerPrescriptionPrint } from "@/app/painel/prontuario/actions";

export const metadata: Metadata = { title: "Receituário" };

export default async function PrescriptionPage({ params, searchParams }: PageProps<"/imprimir/receituario/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const { id } = await params;
  const { imprimir } = await searchParams;
  const record = await db.medicalRecord.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      clinic: { select: { name: true, phone: true, email: true, address: true } },
      pet: { include: { tutor: true } },
      vet: { select: { name: true, crmv: true, crmvUf: true } },
      administrations: { include: { medication: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!record) notFound();

  const { clinic, pet, vet } = record;
  const tutor = pet.tutor;
  const contact = [clinic.phone, clinic.email].filter(Boolean).join(" · ");
  const petInfo = [
    SPECIES_LABELS[pet.species],
    pet.breed,
    pet.sex !== "INDEFINIDO" ? SEX_LABELS[pet.sex] : null,
    pet.birthDate ? formatAge(pet.birthDate, record.date) : null,
    record.weightKg ? `${formatDecimal(record.weightKg)} kg` : pet.weightKg ? `${formatDecimal(pet.weightKg)} kg` : null,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PrintBar register={registerPrescriptionPrint.bind(null, record.id)} autoPrint={imprimir === "1"} backHref={`/painel/prontuario/${record.id}`} backLabel="Voltar ao atendimento" />

      <article className="mx-auto my-8 flex min-h-[297mm] max-w-[210mm] flex-col bg-white p-[16mm] text-[13px] leading-relaxed text-slate-900 shadow-sm ring-1 ring-slate-200 print:my-0 print:min-h-[264mm] print:p-0 print:shadow-none print:ring-0">
        <header className="flex items-start justify-between gap-6 border-b-2 border-teal-600 pb-4">
          <div>
            <p className="text-xl font-bold">{clinic.name}</p>
            {clinic.address && <p className="text-slate-600">{clinic.address}</p>}
            {contact && <p className="text-slate-600">{contact}</p>}
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact]">
            <PawPrint className="size-6" aria-hidden />
          </span>
        </header>

        <h1 className="mt-6 text-center text-lg font-bold uppercase tracking-[0.2em]">Receituário</h1>

        <section className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1 rounded-lg bg-slate-50 p-4 print:bg-transparent print:p-0">
          <p><span className="text-slate-500">Paciente:</span> <strong>{pet.name}</strong></p>
          <p><span className="text-slate-500">Tutor:</span> <strong>{tutor.name}</strong></p>
          <p className="text-slate-700">{petInfo.join(" · ")}</p>
          <p className="text-slate-700">{tutor.cpf ? `CPF ${formatCpf(tutor.cpf)}` : tutor.phone}</p>
          {tutor.address && <p className="col-span-2 text-slate-700"><span className="text-slate-500">Endereço:</span> {tutor.address}</p>}
        </section>

        <section className="mt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Medicamentos</h2>
          {record.administrations.length === 0 ? (
            <p className="mt-2 text-slate-600">Nenhum medicamento registrado neste atendimento.</p>
          ) : (
            <ol className="mt-2 space-y-3">
              {record.administrations.map((a, index) => (
                <li key={a.id} className="flex gap-3 border-b border-dashed border-slate-200 pb-3 last:border-0">
                  <span className="font-semibold text-teal-700">{index + 1}.</span>
                  <div className="flex-1">
                    <p>
                      <strong>{a.medication.name}</strong>
                      {a.medication.presentation && <span className="text-slate-600"> · {a.medication.presentation}</span>}
                    </p>
                    <p className="text-slate-700">
                      Dose: {formatDecimal(a.dose, 3)} {a.medication.unit} · Via {ROUTE_LABELS[a.route].toLowerCase()}
                    </p>
                    {a.notes && <p className="text-slate-700">{a.notes}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {record.treatment && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Orientações</h2>
            <p className="mt-2 whitespace-pre-line">{record.treatment}</p>
          </section>
        )}

        <footer className="mt-auto pt-16">
          <div className="mx-auto w-72 border-t border-slate-400 pt-2 text-center">
            <p className="font-semibold">{vet.name}</p>
            {vet.crmv && <p className="text-slate-600">CRMV-{vet.crmvUf ?? ""} {vet.crmv}</p>}
          </div>
          <p className="mt-8 text-center text-xs text-slate-500">
            Atendimento de {formatDate(record.date, user.timezone)}
          </p>
        </footer>
      </article>
    </div>
  );
}
