"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { cn } from "@/lib/utils";
import { acceptInvite } from "./actions";

export function AcceptInviteForm({ token, name, email }: { token: string; name: string; email: string }) {
  const [state, action, pending] = useActionState(acceptInvite.bind(null, token), null as FormState);
  const [mode, setMode] = useState<"novo" | "existente">(state?.fields?.mode === "existente" ? "existente" : "novo");
  const v = { name, email, ...state?.fields };

  return (
    <form action={action} className="mt-6 space-y-4">
      <div role="radiogroup" aria-label="Tipo de acesso" className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm">
        {(
          [
            ["novo", "Primeiro acesso"],
            ["existente", "Já tenho conta"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              "rounded-md px-3 py-1.5 font-medium transition",
              mode === value ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <input type="hidden" name="mode" value={mode} />
      <FormMessage state={state} />

      {mode === "novo" ? (
        <>
          <Field label="Seu nome" htmlFor="name">
            <Input id="name" name="name" defaultValue={v.name} autoComplete="name" required />
          </Field>
          <Field label="E-mail" htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={v.email} autoComplete="email" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Crie uma senha" htmlFor="password">
              <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
            </Field>
            <Field label="Repita a senha" htmlFor="confirm">
              <Input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" required />
            </Field>
          </div>
          <p className="text-xs text-slate-500">Mínimo de 8 caracteres.</p>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600">Já usa o portal em outra clínica? Entre com a mesma conta para ver tudo num lugar só.</p>
          <Field label="E-mail" htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={v.email} autoComplete="email" required />
          </Field>
          <Field label="Senha" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
        </>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Aguarde..." : mode === "novo" ? "Criar meu acesso" : "Entrar e ligar à clínica"}
      </Button>
    </form>
  );
}
