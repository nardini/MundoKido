"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { createClinic } from "./actions";

export function NewClinicForm() {
  const [state, action, pending] = useActionState(createClinic, null);

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <Field label="Nome da clínica" htmlFor="clinicName">
        <Input id="clinicName" name="clinicName" defaultValue={state?.fields?.clinicName} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nome do admin da clínica" htmlFor="adminName">
          <Input id="adminName" name="adminName" defaultValue={state?.fields?.adminName} required />
        </Field>
        <Field label="E-mail do admin" htmlFor="adminEmail">
          <Input id="adminEmail" name="adminEmail" type="email" defaultValue={state?.fields?.adminEmail} required />
        </Field>
        <Field label="Senha provisória" htmlFor="adminPassword">
          <Input id="adminPassword" name="adminPassword" type="text" minLength={8} required autoComplete="off" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Cadastrando..." : "Cadastrar clínica"}</Button>
    </form>
  );
}
