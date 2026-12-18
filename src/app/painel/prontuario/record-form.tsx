"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { ROUTE_LABELS, ROUTES } from "@/lib/labels";
import { createRecord } from "./actions";

type MedicationOption = { id: string; name: string; unit: string; presentation: string | null };
type Row = { key: number; medicationId: string; dose: string; route: string; notes: string };

let nextKey = 1;
const emptyRow = (): Row => ({ key: nextKey++, medicationId: "", dose: "", route: "ORAL", notes: "" });

export function RecordForm({
  petId,
  appointmentId,
  medications,
  initialComplaint,
}: {
  petId: string;
  appointmentId: string | null;
  medications: MedicationOption[];
  initialComplaint?: string;
}) {
  const [state, action, pending] = useActionState(createRecord.bind(null, { petId, appointmentId }), null as FormState);
  const [rows, setRows] = useState<Row[]>([]);
  const v: Record<string, string | undefined> = { complaint: initialComplaint, ...state?.fields };

  const update = (key: number, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const payload = JSON.stringify(rows.map(({ medicationId, dose, route, notes }) => ({ medicationId, dose, route, notes })));

  return (
    <form action={action} className="space-y-6">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Queixa / anamnese" htmlFor="complaint" className="sm:col-span-2">
          <Textarea id="complaint" name="complaint" defaultValue={v.complaint} required />
        </Field>
        <Field label="Peso (kg)" htmlFor="weightKg">
          <Input id="weightKg" name="weightKg" inputMode="decimal" defaultValue={v.weightKg} placeholder="12,5" />
        </Field>
        <Field label="Temperatura (°C)" htmlFor="temperatureC">
          <Input id="temperatureC" name="temperatureC" inputMode="decimal" defaultValue={v.temperatureC} placeholder="38,5" />
        </Field>
        <Field label="Exame físico" htmlFor="exam" className="sm:col-span-2">
          <Textarea id="exam" name="exam" defaultValue={v.exam} />
        </Field>
        <Field label="Diagnóstico" htmlFor="diagnosis" className="sm:col-span-2">
          <Textarea id="diagnosis" name="diagnosis" defaultValue={v.diagnosis} />
        </Field>
        <Field label="Conduta / prescrição" htmlFor="treatment" className="sm:col-span-2">
          <Textarea id="treatment" name="treatment" defaultValue={v.treatment} />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="font-semibold">Medicamentos aplicados</legend>
        {medications.length === 0 && (
          <p className="text-sm text-slate-500">Nenhum produto no catálogo. Cadastre em Produtos para registrar aplicações.</p>
        )}
        {rows.map((row, index) => {
          const unit = medications.find((m) => m.id === row.medicationId)?.unit;
          return (
            <div key={row.key} className="grid items-end gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-[2fr_1fr_1fr_2fr_auto]">
              <Field label="Medicamento" htmlFor={`med-${row.key}`}>
                <Select id={`med-${row.key}`} value={row.medicationId} onChange={(e) => update(row.key, { medicationId: e.target.value })} required>
                  <option value="" disabled>Escolha...</option>
                  {medications.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}{m.presentation ? ` (${m.presentation})` : ""}</option>
                  ))}
                </Select>
              </Field>
              <Field label={`Dose${unit ? ` (${unit})` : ""}`} htmlFor={`dose-${row.key}`}>
                <Input id={`dose-${row.key}`} inputMode="decimal" value={row.dose} onChange={(e) => update(row.key, { dose: e.target.value })} required />
              </Field>
              <Field label="Via" htmlFor={`route-${row.key}`}>
                <Select id={`route-${row.key}`} value={row.route} onChange={(e) => update(row.key, { route: e.target.value })}>
                  {ROUTES.map((r) => (
                    <option key={r} value={r}>{ROUTE_LABELS[r]}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Observação" htmlFor={`notes-${row.key}`}>
                <Input id={`notes-${row.key}`} value={row.notes} onChange={(e) => update(row.key, { notes: e.target.value })} />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remover medicamento ${index + 1}`}
                onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          );
        })}
        {medications.length > 0 && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setRows((all) => [...all, emptyRow()])}>
            <Plus className="size-4" aria-hidden /> Adicionar medicamento
          </Button>
        )}
        <input type="hidden" name="medications" value={payload} />
      </fieldset>

      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : appointmentId ? "Concluir atendimento" : "Salvar atendimento"}</Button>
    </form>
  );
}
