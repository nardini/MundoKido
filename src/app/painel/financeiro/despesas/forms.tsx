"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select } from "@/components/ui/form";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, METHOD_LABELS, METHODS } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { createExpense, payExpense } from "./actions";

export function ExpenseForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(createExpense, null as FormState);
  const v = state?.success ? {} : (state?.fields ?? {});
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Descrição" htmlFor="description" className="sm:col-span-2">
          <Input id="description" name="description" defaultValue={v.description} placeholder="Ex.: Aluguel da sala, Conta de luz" required />
        </Field>
        <Field label="Categoria" htmlFor="category">
          <Select id="category" name="category" defaultValue={v.category ?? "OUTROS"}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Fornecedor (opcional)" htmlFor="supplier">
          <Input id="supplier" name="supplier" defaultValue={v.supplier} />
        </Field>
        <Field label="Valor (R$)" htmlFor="amount">
          <Input id="amount" name="amount" inputMode="decimal" defaultValue={v.amount} required />
        </Field>
        <Field label="Vencimento" htmlFor="dueDate">
          <DatePicker id="dueDate" name="dueDate" defaultValue={v.dueDate ?? today} required />
        </Field>
        <Field label="Repetir" htmlFor="repeat">
          <Select id="repeat" name="repeat" defaultValue={v.repeat ?? "1"} searchable={false}>
            <option value="1">Só uma vez</option>
            {[2, 3, 6, 12, 24].map((n) => (
              <option key={n} value={n}>Todo mês, por {n} meses</option>
            ))}
          </Select>
        </Field>
        <Field label="Observação" htmlFor="notes" className="sm:col-span-2">
          <Input id="notes" name="notes" defaultValue={v.notes} placeholder="Ex.: código de barras, nº do contrato" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Lançar conta"}</Button>
    </form>
  );
}

export function PayExpense({ expenseId, today }: { expenseId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(payExpense.bind(null, expenseId), null as FormState);
  if (!open) {
    return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Pagar</Button>;
  }
  return (
    <form action={action} className="flex w-full flex-wrap items-end gap-2 pt-2">
      {state?.error && <p role="alert" className="w-full text-sm text-red-600">{state.error}</p>}
      <Field label="Pago em" htmlFor={`paidAt-${expenseId}`}>
        <DatePicker id={`paidAt-${expenseId}`} name="paidAt" defaultValue={today} required className="w-40" />
      </Field>
      <Field label="Forma" htmlFor={`method-${expenseId}`}>
        <Select id={`method-${expenseId}`} name="paidMethod" defaultValue="PIX" className="w-52">
          {METHODS.map((m) => (
            <option key={m} value={m}>{METHOD_LABELS[m]}</option>
          ))}
        </Select>
      </Field>
      <Button type="submit" size="sm" disabled={pending}>Confirmar</Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
    </form>
  );
}
