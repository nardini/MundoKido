"use client";

import { useActionState, useState } from "react";
import { AddressFields } from "@/components/address-fields";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { MaskedInput } from "@/components/ui/masked-input";
import type { FormState } from "@/lib/form-state";
import { SEX_LABELS, SEXES, SPECIES, SPECIES_LABELS } from "@/lib/labels";
import { savePet, saveTutor } from "./actions";

type Values = Record<string, string | undefined>;

export function TutorForm({ tutorId = null, initial = {} }: { tutorId?: string | null; initial?: Values }) {
  const [state, action, pending] = useActionState(saveTutor.bind(null, tutorId), null as FormState);
  const v = { ...initial, ...state?.fields };

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-6">
        <Field label="Nome completo" htmlFor="name" className="sm:col-span-6">
          <Input id="name" name="name" defaultValue={v.name} required />
        </Field>
        <Field label="Telefone / WhatsApp" htmlFor="phone" className="sm:col-span-2">
          <MaskedInput mask="phone" id="phone" name="phone" defaultValue={v.phone} required />
        </Field>
        <Field label="E-mail" htmlFor="email" className="sm:col-span-2">
          <MaskedInput mask="email" id="email" name="email" defaultValue={v.email} />
        </Field>
        <Field label="CPF" htmlFor="cpf" className="sm:col-span-2">
          <MaskedInput mask="cpf" id="cpf" name="cpf" defaultValue={v.cpf} />
        </Field>
        <AddressFields initial={v} />
        <Field label="Observações" htmlFor="notes" className="sm:col-span-6">
          <Textarea id="notes" name="notes" defaultValue={v.notes} />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : tutorId ? "Salvar alterações" : "Cadastrar tutor"}
      </Button>
    </form>
  );
}

export function PetForm({
  tutorId,
  petId = null,
  initial = {},
  submitLabel,
}: {
  tutorId: string;
  petId?: string | null;
  initial?: Values & { neutered?: string };
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState(savePet.bind(null, { tutorId, petId }), null as FormState);
  // Ao cadastrar um pet novo com sucesso, o formulário volta vazio.
  const v = { ...initial, ...state?.fields };
  const formKey = petId ? "edit" : String(state?.success ?? "");

  return (
    <form key={formKey} action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nome" htmlFor="pet-name">
          <Input id="pet-name" name="name" defaultValue={v.name} required />
        </Field>
        <Field label="Espécie" htmlFor="species">
          <Select id="species" name="species" defaultValue={v.species ?? "CAO"}>
            {SPECIES.map((s) => (
              <option key={s} value={s}>{SPECIES_LABELS[s]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Sexo" htmlFor="sex">
          <Select id="sex" name="sex" defaultValue={v.sex ?? "INDEFINIDO"}>
            {SEXES.map((s) => (
              <option key={s} value={s}>{SEX_LABELS[s]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Raça" htmlFor="breed">
          <Input id="breed" name="breed" defaultValue={v.breed} />
        </Field>
        <Field label="Pelagem / cor" htmlFor="color">
          <Input id="color" name="color" defaultValue={v.color} />
        </Field>
        <Field label="Nascimento" htmlFor="birthDate">
          <DatePicker id="birthDate" name="birthDate" defaultValue={v.birthDate} max={new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field label="Peso (kg)" htmlFor="weightKg">
          <Input id="weightKg" name="weightKg" inputMode="decimal" defaultValue={v.weightKg} placeholder="12,5" />
        </Field>
        <Field label="Observações" htmlFor="pet-notes" className="sm:col-span-2">
          <Input id="pet-notes" name="notes" defaultValue={v.notes} placeholder="Alergias, temperamento..." />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="neutered" defaultChecked={v.neutered === "true"} className="size-4 rounded accent-teal-600" />
        Castrado(a)
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : (submitLabel ?? (petId ? "Salvar alterações" : "Cadastrar pet"))}
      </Button>
    </form>
  );
}

/** Mostra o conteúdo só depois de clicar no botão (para formulários de edição). */
export function Reveal({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div className="space-y-3">
      {children}
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Fechar
      </Button>
    </div>
  );
}
