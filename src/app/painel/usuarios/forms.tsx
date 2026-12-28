"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import { AddressFields } from "@/components/address-fields";
import { MaskedInput } from "@/components/ui/masked-input";
import { UFS } from "@/lib/documents";
import type { FormState } from "@/lib/form-state";
import { CLINIC_ROLES, ROLE_LABELS } from "@/lib/roles";
import { createTeamMember, resetPassword, updateTeamMember } from "./actions";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-slate-100 pt-5 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="float-left w-full font-semibold text-slate-900">{title}</legend>
      {description && <p className="clear-left text-sm text-slate-500">{description}</p>}
      <div className="clear-left">{children}</div>
    </fieldset>
  );
}

/** Ficha da pessoa da equipe. Sem `userId` cria a pessoa (com senha provisória); com `userId` edita. */
export function MemberForm({
  userId = null,
  initial = {},
  lockRole = false,
}: {
  userId?: string | null;
  initial?: Record<string, string | undefined>;
  lockRole?: boolean;
}) {
  const [state, action, pending] = useActionState(
    userId ? updateTeamMember.bind(null, userId) : createTeamMember,
    null as FormState,
  );
  const v: Record<string, string | undefined> = { role: "RECEPCAO", ...initial, ...state?.fields };
  const [role, setRole] = useState(v.role ?? "RECEPCAO");
  // Controlado para não ser apagado quando o formulário volta com erro.
  const [password, setPassword] = useState("");
  return (
    <form action={action} className="space-y-6">
      <FormMessage state={state} />

      <Section title="Acesso ao sistema">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail (login)" htmlFor="email">
            <MaskedInput mask="email" id="email" name="email" defaultValue={v.email} required autoComplete="off" />
          </Field>
          <Field label="Perfil" htmlFor="role">
            {lockRole && <input type="hidden" name="role" value={role} />}
            <Select id="role" name={lockRole ? undefined : "role"} value={role} onChange={(event) => setRole(event.target.value)} disabled={lockRole}>
              {CLINIC_ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </Select>
          </Field>
          {!userId && (
            <Field label="Senha provisória" htmlFor="password">
              <Input
                id="password"
                name="password"
                type="text"
                minLength={8}
                required
                autoComplete="off"
                placeholder="Mínimo de 8 caracteres"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
          )}
        </div>
      </Section>

      <Section title="Dados pessoais">
        <div className="grid gap-4 sm:grid-cols-6">
          <Field label="Nome completo" htmlFor="name" className="sm:col-span-4">
            <Input id="name" name="name" defaultValue={v.name} required />
          </Field>
          <Field label="Data de nascimento" htmlFor="birthDate" className="sm:col-span-2">
            <DatePicker id="birthDate" name="birthDate" defaultValue={v.birthDate} max={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label="CPF" htmlFor="cpf" className="sm:col-span-2">
            <MaskedInput mask="cpf" id="cpf" name="cpf" defaultValue={v.cpf} required />
          </Field>
          <Field label="RG" htmlFor="rg" className="sm:col-span-2">
            <Input id="rg" name="rg" defaultValue={v.rg} />
          </Field>
          <Field label="Celular" htmlFor="phone" className="sm:col-span-2">
            <MaskedInput mask="phone" id="phone" name="phone" defaultValue={v.phone} required />
          </Field>
        </div>
      </Section>

      <Section title="Dados profissionais">
        <div className="grid gap-4 sm:grid-cols-6">
          <Field label={role === "VETERINARIO" ? "CRMV" : "CRMV (se houver)"} htmlFor="crmv" className="sm:col-span-2">
            <Input id="crmv" name="crmv" defaultValue={v.crmv} inputMode="numeric" required={role === "VETERINARIO"} />
          </Field>
          <Field label="UF do CRMV" htmlFor="crmvUf" className="sm:col-span-1">
            <Select id="crmvUf" name="crmvUf" defaultValue={v.crmvUf ?? ""} placeholder="UF">
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </Select>
          </Field>
          <Field label="Especialidade / função" htmlFor="specialty" className="sm:col-span-3">
            <Input id="specialty" name="specialty" defaultValue={v.specialty} placeholder="Ex.: Clínica geral, Dermatologia, Recepcionista" />
          </Field>
          <Field label="Data de admissão" htmlFor="hiredAt" className="sm:col-span-2">
            <DatePicker id="hiredAt" name="hiredAt" defaultValue={v.hiredAt} />
          </Field>
        </div>
      </Section>

      <Section title="Contato de emergência">
        <div className="grid gap-4 sm:grid-cols-6">
          <Field label="Nome" htmlFor="emergencyName" className="sm:col-span-3">
            <Input id="emergencyName" name="emergencyName" defaultValue={v.emergencyName} />
          </Field>
          <Field label="Parentesco" htmlFor="emergencyRelation" className="sm:col-span-1">
            <Input id="emergencyRelation" name="emergencyRelation" defaultValue={v.emergencyRelation} placeholder="Ex.: Mãe" />
          </Field>
          <Field label="Telefone" htmlFor="emergencyPhone" className="sm:col-span-2">
            <MaskedInput mask="phone" id="emergencyPhone" name="emergencyPhone" defaultValue={v.emergencyPhone} />
          </Field>
        </div>
      </Section>

      <Section title="Endereço">
        <div className="grid gap-4 sm:grid-cols-6">
          <AddressFields initial={v} />
        </div>
      </Section>

      <Section title="Observações">
        <Textarea id="notes" name="notes" defaultValue={v.notes} aria-label="Observações" />
      </Section>

      <Button type="submit" disabled={pending}>
        {pending ? "Salvando..." : userId ? "Salvar alterações" : "Adicionar à equipe"}
      </Button>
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
