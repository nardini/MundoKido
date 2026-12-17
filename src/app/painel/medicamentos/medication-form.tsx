"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/labels";
import { createMedication } from "./actions";

export function MedicationForm() {
  const [state, action, pending] = useActionState(createMedication, null);
  const v = state?.fields ?? {};

  return (
    <form key={state?.success} action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nome" htmlFor="name">
          <Input id="name" name="name" defaultValue={v.name} placeholder="Ex.: Dipirona" required />
        </Field>
        <Field label="Categoria" htmlFor="category">
          <Select id="category" name="category" defaultValue={v.category ?? "MEDICAMENTO"}>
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
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Adicionar ao catálogo"}</Button>
    </form>
  );
}
