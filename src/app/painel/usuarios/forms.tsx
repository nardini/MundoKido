"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";
import { CLINIC_ROLES, ROLE_LABELS } from "@/lib/roles";
import { createTeamMember, resetPassword } from "./actions";

export function NewMemberForm() {
  const [state, action, pending] = useActionState(createTeamMember, null);

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" htmlFor="name">
          <Input id="name" name="name" defaultValue={state?.fields?.name} required />
        </Field>
        <Field label="E-mail" htmlFor="email">
          <Input id="email" name="email" type="email" defaultValue={state?.fields?.email} required />
        </Field>
        <Field label="Perfil" htmlFor="role">
          <Select id="role" name="role" key={state?.fields?.role} defaultValue={state?.fields?.role || "RECEPCAO"}>
            {CLINIC_ROLES.map((role) => (
              <option key={role} value={role}>{ROLE_LABELS[role]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Senha provisória" htmlFor="password">
          <Input id="password" name="password" type="text" minLength={8} required autoComplete="off" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Adicionando..." : "Adicionar à equipe"}</Button>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(resetPassword, null);

  if (!open) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Trocar senha
      </Button>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <Input name="password" type="text" placeholder="Nova senha" minLength={8} required className="h-8 w-36" autoComplete="off" />
      <Button type="submit" size="sm" disabled={pending}>Salvar</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
      <FormMessage state={state} />
    </form>
  );
}
