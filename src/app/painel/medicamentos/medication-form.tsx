"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { createMedication } from "./actions";

export function MedicationForm() {
  const [state, action, pending] = useActionState(createMedication, null);
  const v = state?.fields ?? {};

  return (
    <form key={state?.success} action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Nome" htmlFor="name">
          <Input id="name" name="name" defaultValue={v.name} placeholder="Ex.: Dipirona" required />
        </Field>
        <Field label="Princípio ativo" htmlFor="activeIngredient">
          <Input id="activeIngredient" name="activeIngredient" defaultValue={v.activeIngredient} />
        </Field>
        <Field label="Apresentação" htmlFor="presentation">
          <Input id="presentation" name="presentation" defaultValue={v.presentation} placeholder="Ex.: Gotas 500 mg/ml" />
        </Field>
        <Field label="Unidade da dose" htmlFor="unit">
          <Input id="unit" name="unit" defaultValue={v.unit} placeholder="ml, comprimido, mg..." list="units" required />
          <datalist id="units">
            {["ml", "mg", "comprimido", "gota", "dose", "aplicação", "g"].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Adicionar ao catálogo"}</Button>
    </form>
  );
}
