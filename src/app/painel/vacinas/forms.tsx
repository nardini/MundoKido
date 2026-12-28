"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { saveVaccination } from "./actions";

export type VaccineProduct = { id: string; name: string; boosterDays: number | null };
type Values = Record<string, string | undefined>;

function plusDays(day: string, days: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Registrar ou editar uma dose na carteira.
 * `locked`: dose que veio de um atendimento (só reforço, lote, fabricante e observações mudam).
 */
type Props = {
  petId: string;
  vaccinationId?: string | null;
  initial?: Values;
  products: VaccineProduct[];
  vets: { id: string; name: string }[];
  today: string;
  canTreat: boolean;
  locked?: boolean;
};

export function VaccinationForm(props: Props) {
  const { petId, vaccinationId = null } = props;
  const [state, action, pending] = useActionState(saveVaccination.bind(null, { petId, vaccinationId }), null as FormState);
  // Ao adicionar uma dose com sucesso, o formulário volta vazio.
  const formKey = vaccinationId ? "edit" : String(state?.success ?? "");
  return <Fields key={formKey} {...props} state={state} action={action} pending={pending} />;
}

function Fields({
  vaccinationId = null,
  initial = {},
  products,
  vets,
  today,
  canTreat,
  locked = false,
  state,
  action,
  pending,
}: Props & { state: FormState; action: (formData: FormData) => void; pending: boolean }) {
  const v: Values = { ...initial, ...state?.fields };
  const [medicationId, setMedicationId] = useState(v.medicationId ?? "");
  const [appliedAt, setAppliedAt] = useState(v.appliedAt ?? today);
  const [nextDoseAt, setNextDoseAt] = useState(v.nextDoseAt ?? "");
  // Até a pessoa mexer no reforço, ele acompanha o intervalo cadastrado na vacina.
  const [nextTouched, setNextTouched] = useState(Boolean(v.nextDoseAt));
  const [external, setExternal] = useState(canTreat ? v.external === "on" : true);

  const suggest = (productId: string, day: string) => {
    if (nextTouched) return;
    const product = products.find((p) => p.id === productId);
    setNextDoseAt(product?.boosterDays && day ? plusDays(day, product.boosterDays) : "");
  };

  const selected = products.find((p) => p.id === medicationId);

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        {!locked && (
          <>
            <Field label="Vacina" htmlFor="vac-medication">
              <Select
                id="vac-medication"
                name="medicationId"
                value={medicationId}
                onChange={(event) => {
                  setMedicationId(event.target.value);
                  suggest(event.target.value, appliedAt);
                }}
              >
                <option value="">Outra (digitar o nome)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            {!medicationId && (
              <Field label="Nome da vacina" htmlFor="vac-name">
                <Input id="vac-name" name="name" defaultValue={v.name} placeholder="Ex.: V8, Giárdia, Gripe canina" required />
              </Field>
            )}
            <Field label="Aplicada em" htmlFor="vac-applied">
              <DatePicker
                id="vac-applied"
                name="appliedAt"
                value={appliedAt}
                onChange={(day) => {
                  setAppliedAt(day);
                  suggest(medicationId, day);
                }}
                max={today}
                required
              />
            </Field>
          </>
        )}
        <Field label="Próximo reforço" htmlFor="vac-next">
          <DatePicker
            id="vac-next"
            name="nextDoseAt"
            value={nextDoseAt}
            onChange={(day) => {
              setNextDoseAt(day);
              setNextTouched(true);
            }}
            min={plusDays(locked ? (v.appliedAt ?? today) : appliedAt || today, 1)}
            placeholder="Sem reforço"
          />
        </Field>
        <Field label="Lote" htmlFor="vac-lot">
          <Input id="vac-lot" name="lot" defaultValue={v.lot} />
        </Field>
        <Field label="Fabricante" htmlFor="vac-manufacturer">
          <Input id="vac-manufacturer" name="manufacturer" defaultValue={v.manufacturer} />
        </Field>
        {!locked && !external && (
          <Field label="Aplicada por" htmlFor="vac-vet">
            <Select id="vac-vet" name="vetId" defaultValue={v.vetId ?? ""}>
              <option value="">Não informado</option>
              {vets.map((vet) => (
                <option key={vet.id} value={vet.id}>{vet.name}</option>
              ))}
            </Select>
          </Field>
        )}
        {!locked && external && (
          <Field label="Onde foi aplicada" htmlFor="vac-place">
            <Input id="vac-place" name="externalPlace" defaultValue={v.externalPlace} placeholder="Nome da clínica ou campanha" />
          </Field>
        )}
        <Field label="Observações" htmlFor="vac-notes" className={locked ? "sm:col-span-3" : "sm:col-span-2"}>
          <Input id="vac-notes" name="notes" defaultValue={v.notes} placeholder="Reação, dose do protocolo (1ª, 2ª...)" />
        </Field>
      </div>
      {!locked && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="external"
            checked={external}
            disabled={!canTreat}
            onChange={(event) => setExternal(event.target.checked)}
            className="size-4 rounded accent-teal-600"
          />
          Aplicada em outra clínica (transcrição da carteira antiga)
          {!canTreat && <input type="hidden" name="external" value="on" />}
        </label>
      )}
      {!locked && !vaccinationId && (
        <p className="text-xs text-slate-500">
          Este registro não dá baixa no estoque nem gera cobrança. Para uma vacina aplicada agora, use o atendimento: ela entra na carteira sozinha.
        </p>
      )}
      {selected?.boosterDays && !nextTouched && (
        <p className="text-xs text-slate-500">Reforço sugerido pelo intervalo da vacina: a cada {selected.boosterDays} dias.</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : vaccinationId ? "Salvar alterações" : "Adicionar à carteira"}
      </Button>
    </form>
  );
}
