"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select } from "@/components/ui/form";
import { EMPLOYMENT_LABELS, EMPLOYMENT_TYPES, METHOD_LABELS, METHODS } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { addPayrollItem, markEntryPaid, savePersonPayroll, setEntryBase } from "./actions";

export function PersonPayrollForm({ userId, initial }: { userId: string; initial: Record<string, string> }) {
  const [state, action, pending] = useActionState(savePersonPayroll.bind(null, userId), null as FormState);
  const v = { ...initial, ...state?.fields };
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Vínculo" htmlFor="employmentType">
          <Select id="employmentType" name="employmentType" defaultValue={v.employmentType ?? ""}>
            <option value="">Não informado</option>
            {EMPLOYMENT_TYPES.map((t) => (
              <option key={t} value={t}>{EMPLOYMENT_LABELS[t]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Salário ou valor mensal (R$)" htmlFor="baseSalary">
          <Input id="baseSalary" name="baseSalary" inputMode="decimal" defaultValue={v.baseSalary} />
        </Field>
        <Field label="Dia de pagamento" htmlFor="payDay">
          <Input id="payDay" name="payDay" inputMode="numeric" defaultValue={v.payDay} placeholder="5" />
        </Field>
        <Field label="Banco" htmlFor="bankName">
          <Input id="bankName" name="bankName" defaultValue={v.bankName} />
        </Field>
        <Field label="Agência" htmlFor="bankAgency">
          <Input id="bankAgency" name="bankAgency" defaultValue={v.bankAgency} />
        </Field>
        <Field label="Conta" htmlFor="bankAccount">
          <Input id="bankAccount" name="bankAccount" defaultValue={v.bankAccount} />
        </Field>
        <Field label="Chave PIX" htmlFor="pixKey" className="sm:col-span-3">
          <Input id="pixKey" name="pixKey" defaultValue={v.pixKey} />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
    </form>
  );
}

export function EntryBaseForm({ entryId, base, notes }: { entryId: string; base: string; notes: string }) {
  const [state, action, pending] = useActionState(setEntryBase.bind(null, entryId), null as FormState);
  const v = state?.fields ?? { baseSalary: base, notes };
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
        <Field label="Salário base do mês (R$)" htmlFor="baseSalary">
          <Input id="baseSalary" name="baseSalary" inputMode="decimal" defaultValue={v.baseSalary} />
        </Field>
        <Field label="Observação" htmlFor="notes">
          <Input id="notes" name="notes" defaultValue={v.notes} />
        </Field>
        <Button type="submit" variant="secondary" disabled={pending}>Salvar</Button>
      </div>
    </form>
  );
}

export function PayrollItemForm({ entryId }: { entryId: string }) {
  const [state, action, pending] = useActionState(addPayrollItem.bind(null, entryId), null as FormState);
  const v = state?.success ? {} : (state?.fields ?? {});
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_2fr_1fr_auto]">
        <Field label="Tipo" htmlFor="kind">
          <Select id="kind" name="kind" defaultValue={v.kind ?? "PROVENTO"} searchable={false}>
            <option value="PROVENTO">Provento</option>
            <option value="DESCONTO">Desconto</option>
          </Select>
        </Field>
        <Field label="Descrição" htmlFor="description">
          <Input id="description" name="description" defaultValue={v.description} placeholder="Ex.: Horas extras, INSS, Vale-transporte" required />
        </Field>
        <Field label="Valor (R$)" htmlFor="amount">
          <Input id="amount" name="amount" inputMode="decimal" defaultValue={v.amount} required />
        </Field>
        <Button type="submit" variant="secondary" disabled={pending}>Adicionar</Button>
      </div>
    </form>
  );
}

export function MarkPaidForm({ entryId, today }: { entryId: string; today: string }) {
  const [state, action, pending] = useActionState(markEntryPaid.bind(null, entryId), null as FormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Data do pagamento" htmlFor="paidAt">
          <DatePicker id="paidAt" name="paidAt" defaultValue={state?.fields?.paidAt ?? today} required />
        </Field>
        <Field label="Forma" htmlFor="paidMethod">
          <Select id="paidMethod" name="paidMethod" defaultValue={state?.fields?.paidMethod ?? "PIX"}>
            {METHODS.filter((m) => !m.startsWith("CARTAO")).map((m) => (
              <option key={m} value={m}>{METHOD_LABELS[m]}</option>
            ))}
          </Select>
        </Field>
        <Button type="submit" disabled={pending}>Marcar como pago</Button>
      </div>
    </form>
  );
}
