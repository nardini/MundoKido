import type { Metadata } from "next";
import { SpeciesIcon } from "@/components/species-icon";
import Link from "next/link";
import { History, Printer } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PrintPrompt } from "@/components/print-prompt";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { ROUTE_LABELS, formatDecimal } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";

export const metadata: Metadata = { title: "Atendimento" };

export default async function RecordPage({ params, searchParams }: PageProps<"/painel/prontuario/[id]">) {
  const user = await requireClinicUser(["ADMIN_CLINICA", "VETERINARIO"]);
  const { id } = await params;
  const { novo } = await searchParams;
  const record = await db.medicalRecord.findFirst({
    where: { id, clinicId: user.clinicId },
    include: {
      pet: { include: { tutor: { select: { name: true } } } },
      vet: { select: { name: true } },
      appointment: { select: { id: true, reason: true } },
      administrations: { include: { medication: true }, orderBy: { createdAt: "asc" } },
      prescriptionPrints: { include: { printedBy: { select: { name: true } } }, orderBy: { printedAt: "desc" } },
    },
  });
  if (!record) notFound();

  const sections = [
    ["Queixa / anamnese", record.complaint],
    ["Exame físico", record.exam],
    ["Diagnóstico", record.diagnosis],
    ["Conduta / prescrição", record.treatment],
  ].filter(([, value]) => value) as [string, string][];

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`Atendimento de ${record.pet.name}`}
        description={`${formatDateTime(record.date, user.timezone)} · ${record.vet.name}`}
        back={{ href: `/painel/pets/${record.pet.id}`, label: "Ficha do pet" }}
        actions={
          <a href={`/imprimir/receituario/${record.id}`} target="_blank" rel="noopener" className={buttonClasses("secondary")}>
            <Printer className="size-4" aria-hidden /> Receituário
          </a>
        }
      />
      {novo && record.administrations.length > 0 && (
        <PrintPrompt
          title="Imprimir o receituário?"
          text={`O atendimento foi concluído com ${record.administrations.length} ${record.administrations.length === 1 ? "medicamento" : "medicamentos"}. Você pode imprimir agora ou depois, pelo botão Receituário nesta página.`}
          printHref={`/imprimir/receituario/${record.id}?imprimir=1`}
          printLabel="Imprimir receituário"
          closeHref={`/painel/prontuario/${record.id}`}
        />
      )}
      {novo && <p role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800">Atendimento salvo no prontuário.</p>}

      <Card className="space-y-5">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <SpeciesIcon species={record.pet.species} className="text-slate-500" />
            <Link href={`/painel/pets/${record.pet.id}`} className="font-medium text-teal-700 hover:underline">{record.pet.name}</Link>
            · Tutor: {record.pet.tutor.name}
          </span>
          {record.weightKg && <span>Peso: {formatDecimal(record.weightKg)} kg</span>}
          {record.temperatureC && <span>Temperatura: {formatDecimal(record.temperatureC, 1)} °C</span>}
          {record.appointment && (
            <Link href={`/painel/agenda/${record.appointment.id}`} className="text-teal-700 hover:underline">Ver consulta</Link>
          )}
        </div>
        {sections.map(([label, value]) => (
          <div key={label}>
            <h2 className="text-sm font-medium text-slate-500">{label}</h2>
            <p className="mt-1 whitespace-pre-line text-slate-900">{value}</p>
          </div>
        ))}
      </Card>

      <Card className="p-0">
        <h2 className="border-b border-slate-200 px-6 py-4 font-semibold">Medicamentos aplicados</h2>
        {record.administrations.length === 0 ? (
          <p className="px-6 py-4 text-sm text-slate-500">Nenhum medicamento aplicado neste atendimento.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-2 font-medium">Medicamento</th>
                <th className="px-6 py-2 font-medium">Dose</th>
                <th className="px-6 py-2 font-medium">Via</th>
                <th className="px-6 py-2 font-medium">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {record.administrations.map((a) => (
                <tr key={a.id}>
                  <td className="px-6 py-3">
                    <p className="font-medium">{a.medication.name}</p>
                    {a.medication.presentation && <p className="text-xs text-slate-500">{a.medication.presentation}</p>}
                  </td>
                  <td className="px-6 py-3">{formatDecimal(a.dose, 3)} {a.medication.unit}</td>
                  <td className="px-6 py-3">{ROUTE_LABELS[a.route]}</td>
                  <td className="px-6 py-3 text-slate-600">{a.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="p-0">
        <h2 className="flex items-center gap-2 border-b border-slate-200 px-6 py-4 font-semibold">
          <History className="size-4 text-slate-500" aria-hidden /> Impressões do receituário
        </h2>
        {record.prescriptionPrints.length === 0 ? (
          <p className="px-6 py-4 text-sm text-slate-500">O receituário deste atendimento ainda não foi impresso.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {record.prescriptionPrints.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 px-6 py-3">
                <span>Impresso por <strong className="font-medium">{p.printedBy.name}</strong></span>
                <span className="text-slate-500">{formatDateTime(p.printedAt, user.timezone)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
