"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { registerAdjustment, registerEntry, registerExit, updateMinStock } from "./actions";

type Product = { id: string; label: string; unit: string };

export function EntryForm({ products, medicationId }: { products: Product[]; medicationId?: string }) {
  const [state, action, pending] = useActionState(registerEntry, null as FormState);
  const v = state?.fields ?? {};
  const fixed = medicationId ? products.find((p) => p.id === medicationId) : undefined;

  return (
    <form key={state?.success} action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className={fixed ? "grid gap-4 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-4"}>
        {fixed ? (
          <input type="hidden" name="medicationId" value={fixed.id} />
        ) : (
          <Field label="Produto" htmlFor="entry-product" className="sm:col-span-2">
            <Select id="entry-product" name="medicationId" defaultValue={v.medicationId ?? ""} required>
              <option value="" disabled>Escolha o produto...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={`Quantidade${fixed ? ` (${fixed.unit})` : ""}`} htmlFor="entry-quantity">
          <Input id="entry-quantity" name="quantity" inputMode="decimal" defaultValue={v.quantity} required />
        </Field>
        <Field label="Lote" htmlFor="entry-lot">
          <Input id="entry-lot" name="lot" defaultValue={v.lot} />
        </Field>
        <Field label="Validade" htmlFor="entry-expires">
          <DatePicker id="entry-expires" name="expiresAt" defaultValue={v.expiresAt} />
        </Field>
        <Field label="Observação" htmlFor="entry-notes" className={fixed ? "" : "sm:col-span-3"}>
          <Input id="entry-notes" name="notes" defaultValue={v.notes} placeholder="Fornecedor, nota fiscal..." />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Registrar entrada"}</Button>
    </form>
  );
}

export function ExitForm({ medicationId, unit }: { medicationId: string; unit: string }) {
  const [state, action, pending] = useActionState(registerExit, null as FormState);
  const v = state?.fields ?? {};
  return (
    <form key={state?.success} action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="medicationId" value={medicationId} />
      <Field label={`Quantidade (${unit})`} htmlFor="exit-quantity">
        <Input id="exit-quantity" name="quantity" inputMode="decimal" defaultValue={v.quantity} required />
      </Field>
      <Field label="Motivo" htmlFor="exit-notes">
        <Input id="exit-notes" name="notes" defaultValue={v.notes} placeholder="Perda, vencido, uso interno..." required />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Registrar saída"}</Button>
    </form>
  );
}

export function AdjustForm({ medicationId, unit }: { medicationId: string; unit: string }) {
  const [state, action, pending] = useActionState(registerAdjustment, null as FormState);
  const v = state?.fields ?? {};
  return (
    <form key={state?.success} action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="medicationId" value={medicationId} />
      <Field label={`Quantidade contada (${unit})`} htmlFor="adjust-counted">
        <Input id="adjust-counted" name="counted" inputMode="decimal" defaultValue={v.counted} required />
      </Field>
      <Field label="Observação" htmlFor="adjust-notes">
        <Input id="adjust-notes" name="notes" defaultValue={v.notes} placeholder="Inventário mensal" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Ajustar saldo"}</Button>
    </form>
  );
}

export function MinStockForm({ medicationId, unit, current }: { medicationId: string; unit: string; current: string }) {
  const [state, action, pending] = useActionState(updateMinStock, null as FormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="medicationId" value={medicationId} />
      <Field label={`Avisar quando ficar abaixo de (${unit})`} htmlFor="min-stock">
        <Input id="min-stock" name="minStock" inputMode="decimal" defaultValue={state?.fields?.minStock ?? current} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Salvar mínimo"}</Button>
    </form>
  );
}
