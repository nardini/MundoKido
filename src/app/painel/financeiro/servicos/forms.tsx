"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { saveService } from "./actions";

type Service = { id: string; name: string; price: string; priceLabel: string; isDefault: boolean; active: boolean };

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 rounded border-slate-300 accent-teal-600" />
      {label}
    </label>
  );
}

export function NewServiceForm() {
  const [state, action, pending] = useActionState(saveService.bind(null, null), null as FormState);
  const v = state?.success ? {} : (state?.fields ?? {});
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
        <Field label="Serviço" htmlFor="name">
          <Input id="name" name="name" defaultValue={v.name} placeholder="Ex.: Consulta, Retorno, Vacinação" required />
        </Field>
        <Field label="Preço (R$)" htmlFor="price">
          <Input id="price" name="price" inputMode="decimal" defaultValue={v.price} placeholder="150,00" required />
        </Field>
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Adicionar"}</Button>
      </div>
      <Check name="isDefault" label="Entra sozinho na cobrança ao concluir um atendimento" defaultChecked={v.isDefault === "on"} />
    </form>
  );
}

export function ServiceRow({ service }: { service: Service }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await saveService(service.id, prev, formData);
    if (result?.success) setEditing(false);
    return result;
  }, null as FormState);

  if (!editing) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-sm">
        <div>
          <p className={service.active ? "font-medium" : "font-medium text-slate-400 line-through"}>{service.name}</p>
          <p className="text-xs text-slate-500">
            {service.isDefault ? "Padrão do atendimento" : service.active ? "Adicionado à mão" : "Desativado"}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-medium tabular-nums">{service.priceLabel}</span>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Editar</Button>
        </div>
      </li>
    );
  }
  const v = state?.fields ?? {};
  return (
    <li className="px-6 py-4">
      <form action={action} className="space-y-3">
        <FormMessage state={state} />
        <div className="grid items-end gap-3 sm:grid-cols-[2fr_1fr]">
          <Field label="Serviço" htmlFor={`name-${service.id}`}>
            <Input id={`name-${service.id}`} name="name" defaultValue={v.name ?? service.name} required />
          </Field>
          <Field label="Preço (R$)" htmlFor={`price-${service.id}`}>
            <Input id={`price-${service.id}`} name="price" inputMode="decimal" defaultValue={v.price ?? service.price} required />
          </Field>
        </div>
        <div className="flex flex-wrap gap-6">
          <Check name="isDefault" label="Padrão do atendimento" defaultChecked={service.isDefault} />
          <Check name="active" label="Ativo" defaultChecked={service.active} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={pending}>Salvar</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancelar</Button>
        </div>
      </form>
    </li>
  );
}

