import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PawPrint } from "lucide-react";
import { db } from "@/lib/db";
import { formatAge, formatBirthDate, formatDate } from "@/lib/dates";
import { SEX_LABELS, SPECIES_LABELS } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";
import { petVaccinationCard } from "@/lib/vaccines";
import { PrintBar } from "@/components/print-bar";
import { checkVaccinationCardAccess } from "@/app/painel/vacinas/actions";

export const metadata: Metadata = { title: "Carteira de vacinação" };

export default async function VaccinationCardPrintPage({ params }: PageProps<"/imprimir/vacinas/[petId]">) {
  const user = await requireClinicUser();
  const { petId } = await params;
  const pet = await db.pet.findFirst({
    where: { id: petId, clinicId: user.clinicId },
    include: { tutor: true, clinic: { select: { name: true, phone: true, email: true, address: true } } },
  });
  if (!pet) notFound();

  // Na carteira impressa, da dose mais antiga para a mais nova (como a carteira de papel).
  const doses = (await petVaccinationCard(user.clinicId, pet.id, user.timezone)).reverse();
  const upcoming = doses.filter((d) => d.nextDoseAt && (d.status === "ATRASADO" || d.status === "PROXIMO" || d.status === "EM_DIA"));
  const { clinic } = pet;
  const contact = [clinic.phone, clinic.email].filter(Boolean).join(" · ");
  const petInfo = [
    SPECIES_LABELS[pet.species],
    pet.breed,
    pet.sex !== "INDEFINIDO" ? SEX_LABELS[pet.sex] : null,
    pet.birthDate ? `Nasc. ${formatBirthDate(pet.birthDate)} (${formatAge(pet.birthDate)})` : null,
    pet.color,
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PrintBar
        register={checkVaccinationCardAccess.bind(null, pet.id)}
        autoPrint={false}
        backHref={`/painel/pets/${pet.id}#vacinas`}
        backLabel={`Voltar à ficha de ${pet.name}`}
      />

      <article className="mx-auto my-8 flex min-h-[297mm] max-w-[210mm] flex-col bg-white p-[16mm] text-[13px] leading-relaxed text-slate-900 shadow-sm ring-1 ring-slate-200 print:my-0 print:min-h-0 print:p-0 print:shadow-none print:ring-0">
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

        <h1 className="mt-6 text-center text-lg font-bold uppercase tracking-[0.2em]">Carteira de vacinação</h1>

        <section className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1 rounded-lg bg-slate-50 p-4 print:bg-transparent print:p-0">
          <p><span className="text-slate-500">Paciente:</span> <strong>{pet.name}</strong></p>
          <p><span className="text-slate-500">Tutor:</span> <strong>{pet.tutor.name}</strong></p>
          <p className="text-slate-700">{petInfo.join(" · ")}</p>
          <p className="text-slate-700">{pet.tutor.phone}</p>
        </section>

        <table className="mt-6 w-full border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-slate-300 text-xs uppercase tracking-wider text-slate-500">
              <th className="py-2 pr-3 font-semibold">Vacina</th>
              <th className="py-2 pr-3 font-semibold">Data</th>
              <th className="py-2 pr-3 font-semibold">Lote / fabricante</th>
              <th className="py-2 pr-3 font-semibold">Aplicada por</th>
              <th className="py-2 font-semibold">Reforço</th>
            </tr>
          </thead>
          <tbody>
            {doses.length === 0 && (
              <tr><td colSpan={5} className="py-4 text-slate-600">Nenhuma vacina registrada.</td></tr>
            )}
            {doses.map((d) => (
              <tr key={d.id} className="border-b border-dashed border-slate-200 align-top">
                <td className="py-2 pr-3 font-medium">{d.name}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{formatBirthDate(d.appliedAt)}</td>
                <td className="py-2 pr-3">{[d.lot, d.manufacturer].filter(Boolean).join(" · ") || "—"}</td>
                <td className="py-2 pr-3">
                  {d.external
                    ? `Outra clínica${d.externalPlace ? `: ${d.externalPlace}` : ""}`
                    : d.vet
                      ? `${d.vet.name}${d.vet.crmv ? ` (CRMV-${d.vet.crmvUf ?? ""} ${d.vet.crmv})` : ""}`
                      : "—"}
                </td>
                <td className="py-2 whitespace-nowrap">
                  {d.status === "APLICADO" ? "Feito" : d.nextDoseAt ? formatBirthDate(d.nextDoseAt) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {upcoming.length > 0 && (
          <section className="mt-8 rounded-lg border border-teal-200 bg-teal-50/50 p-4 print:bg-transparent">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-teal-800">Próximas doses</h2>
            <ul className="mt-2 space-y-1">
              {upcoming
                .sort((a, b) => a.nextDoseAt!.getTime() - b.nextDoseAt!.getTime())
                .map((d) => (
                  <li key={d.id}><strong>{formatBirthDate(d.nextDoseAt!)}</strong> · {d.name}</li>
                ))}
            </ul>
          </section>
        )}

        <p className="mt-auto pt-10 text-center text-xs text-slate-500">Emitida em {formatDate(new Date(), user.timezone)}</p>
      </article>
    </div>
  );
}
