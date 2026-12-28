"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";
import { MultiSelect, type MultiOption } from "@/components/ui/multi-select";
import type { FormState } from "@/lib/form-state";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/labels";
import { saveMedication } from "./actions";

export function MedicationForm({
  medicationId = null,
  initial = {},
  similarOptions,
  similarIds = [],
}: {
  medicationId?: string | null;
  initial?: Record<string, string | undefined>;
  /** Outros medicamentos da clínica que podem ser marcados como similares. */
  similarOptions: MultiOption[];
  similarIds?: string[];
}) {
  const [state, action, pending] = useActionState(saveMedication.bind(null, medicationId), null as FormState);
  const v: Record<string, string | undefined> = { ...initial, ...state?.fields };
  const [category, setCategory] = useState(v.category ?? "MEDICAMENTO");
  const options = similarOptions.filter((o) => o.value !== medicationId);

  return (
    <form key={medicationId ? undefined : state?.success} action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nome" htmlFor="name">
          <Input id="name" name="name" defaultValue={v.name} placeholder="Ex.: Dipirona" required />
        </Field>
        <Field label="Categoria" htmlFor="category">
          <Select id="category" name="category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Princípio ativo" htmlFor="activeIngredient">
          <Input id="activeIngredient" name="activeIngredient" defaultValue={v.activeIngredient} />
        </Field>
        <Field label="Apresentação" htmlFor="presentation">
          <Input id="presentation" name="presentation" defaultValue={v.presentation} placeholder="Ex.: Gotas 500 mg/ml" />
        </Field>
        <Field label="Unidade (dose e estoque)" htmlFor="unit">
          <Input id="unit" name="unit" defaultValue={v.unit} placeholder="ml, comprimido, mg..." list="units" required />
          <datalist id="units">
            {["ml", "mg", "comprimido", "gota", "dose", "aplicação", "g"].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
        <Field label="Estoque mínimo" htmlFor="minStock">
          <Input id="minStock" name="minStock" inputMode="decimal" defaultValue={v.minStock} placeholder="Avisar quando ficar abaixo de..." />
        </Field>
        <Field label="Preço de venda por unidade (R$)" htmlFor="salePrice">
          <Input id="salePrice" name="salePrice" inputMode="decimal" defaultValue={v.salePrice} placeholder="Ex.: 4,50" />
        </Field>
        {category === "VACINA" && (
          <Field label="Reforço a cada (dias)" htmlFor="boosterDays">
            <Input id="boosterDays" name="boosterDays" inputMode="numeric" defaultValue={v.boosterDays} placeholder="Ex.: 365 (anual), 21 (filhote)" />
          </Field>
        )}
        {category === "MEDICAMENTO" && (
          <div className="sm:col-span-3">
            <Field label="Similares" htmlFor="similars">
              <MultiSelect
                id="similars"
                name="similarIds"
                options={options}
                defaultValue={similarIds}
                placeholder="Medicamentos que podem substituir este"
                emptyText="Nenhum outro medicamento encontrado."
              />
            </Field>
            <p className="mt-1.5 text-xs text-slate-500">
              Aparecem na ficha de estoque como alternativa quando este acabar.
            </p>
          </div>
        )}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : medicationId ? "Salvar alterações" : "Adicionar ao catálogo"}
      </Button>
    </form>
  );
}
