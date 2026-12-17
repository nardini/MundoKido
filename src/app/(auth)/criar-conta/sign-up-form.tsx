"use client";

import { useActionState } from "react";
import { signUpClinic } from "../actions";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpClinic, null);

  return (
    <form action={action} className="mt-6 space-y-4">
      <FormMessage state={state} />
      <Field label="Nome da clínica" htmlFor="clinicName">
        <Input id="clinicName" name="clinicName" defaultValue={state?.fields?.clinicName} required />
      </Field>
      <Field label="Seu nome" htmlFor="name">
        <Input id="name" name="name" autoComplete="name" defaultValue={state?.fields?.name} required />
      </Field>
      <Field label="E-mail" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.fields?.email} required />
      </Field>
      <Field label="Senha" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Criando..." : "Criar conta"}
      </Button>
    </form>
  );
}
