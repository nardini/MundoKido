"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker, Field, FormMessage, Input, Select, Textarea } from "@/components/ui/form";
import type { FormState } from "@/lib/form-state";
import { METHOD_LABELS, METHODS, formatMoney, moneyInput } from "@/lib/finance-labels";
import {
  addChargeItem,
  cancelCharge,
  createCharge,
  receivePayment,
  reversePayment,
  setChargeDiscount,
  setInstallmentPlan,
  setInvoice,
} from "./actions";

type TutorOption = { id: string; name: string; pets: { id: string; name: string }[] };

export function NewChargeForm({ tutors, initialTutorId }: { tutors: TutorOption[]; initialTutorId?: string }) {
  const [state, action, pending] = useActionState(createCharge, null as FormState);
  const v = state?.fields ?? {};
  const [tutorId, setTutorId] = useState(v.tutorId ?? initialTutorId ?? "");
  const pets = tutors.find((t) => t.id === tutorId)?.pets ?? [];

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tutor" htmlFor="tutorId">
          <Select id="tutorId" name="tutorId" value={tutorId} onChange={(e) => setTutorId(e.target.value)} required>
            <option value="" disabled>Escolha o tutor...</option>
            {tutors.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Pet (opcional)" htmlFor="petId">
          <Select key={tutorId} id="petId" name="petId" defaultValue={v.petId ?? ""} disabled={!pets.length}>
            <option value="">Nenhum</option>
            {pets.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Descrição" htmlFor="description" className="sm:col-span-2">
          <Input id="description" name="description" defaultValue={v.description} placeholder="Ex.: Venda de ração, vacina V10" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Criando..." : "Criar e adicionar itens"}</Button>
    </form>
  );
}

type Source = { value: string; label: string; price: string };

export function AddItemForm({ chargeId, services, products }: { chargeId: string; services: Source[]; products: Source[] }) {
  // A cada item adicionado o formulário recomeça vazio (key muda).
  const [state, action, pending] = useActionState(
    async (prev: (FormState & { key: number }) | null, formData: FormData) => {
      const result = await addChargeItem(chargeId, prev, formData);
      return { ...result, key: (prev?.key ?? 0) + (result?.success ? 1 : 0) };
    },
    null,
  );
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <ItemFields key={state?.key ?? 0} fields={state?.success ? {} : (state?.fields ?? {})} services={services} products={products} pending={pending} />
    </form>
  );
}

function ItemFields({
  fields,
  services,
  products,
  pending,
}: {
  fields: Record<string, string>;
  services: Source[];
  products: Source[];
  pending: boolean;
}) {
  const all = [...services, ...products];
  const [source, setSource] = useState(fields.source ?? "");
  const [price, setPrice] = useState(fields.unitPrice ?? "");
  const choose = (value: string) => {
    setSource(value);
    setPrice(all.find((s) => s.value === value)?.price ?? "");
  };
  return (
    <div className="grid items-end gap-3 sm:grid-cols-[2fr_2fr_1fr_1fr_auto]">
      <Field label="Item" htmlFor="source">
        <Select id="source" name="source" value={source} onChange={(e) => choose(e.target.value)} required>
          <option value="" disabled>Escolha...</option>
          {services.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          {products.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          <option value="outro">Outro (digitar)</option>
        </Select>
      </Field>
      <Field label={source === "outro" ? "Descrição" : "Descrição (opcional)"} htmlFor="item-description">
        <Input id="item-description" name="description" defaultValue={fields.description} required={source === "outro"} />
      </Field>
      <Field label="Quantidade" htmlFor="quantity">
        <Input id="quantity" name="quantity" inputMode="decimal" defaultValue={fields.quantity ?? "1"} />
      </Field>
      <Field label="Preço unit. (R$)" htmlFor="unitPrice">
        <Input id="unitPrice" name="unitPrice" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "..." : "Adicionar"}</Button>
    </div>
  );
}

export function DiscountForm({ chargeId, discount }: { chargeId: string; discount: string }) {
  const [state, action, pending] = useActionState(setChargeDiscount.bind(null, chargeId), null as FormState);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="Desconto (R$)" htmlFor="discount">
        <Input id="discount" name="discount" inputMode="decimal" defaultValue={state?.fields?.discount ?? discount} className="w-32" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>Aplicar</Button>
      {state?.error && <p role="alert" className="w-full text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

export function PaymentForm({ chargeId, balance, nowLocal }: { chargeId: string; balance: number; nowLocal: string }) {
  const [state, action, pending] = useActionState(receivePayment.bind(null, chargeId), null as FormState);
  const v = state?.fields ?? {};
  const [method, setMethod] = useState(v.method ?? "PIX");
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Valor recebido (R$)" htmlFor="amount">
          <Input id="amount" name="amount" inputMode="decimal" defaultValue={v.amount ?? moneyInput(balance)} required />
        </Field>
        <Field label="Forma de pagamento" htmlFor="method">
          <Select id="method" name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m} value={m}>{METHOD_LABELS[m]}</option>
            ))}
          </Select>
        </Field>
        {method === "CARTAO_CREDITO_PARCELADO" && (
          <Field label="Parcelas no cartão" htmlFor="cardInstallments">
            <Select id="cardInstallments" name="cardInstallments" defaultValue={v.cardInstallments ?? "2"}>
              {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>{n}x</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Data e hora do pagamento" htmlFor="paidAt">
          <Input id="paidAt" name="paidAt" type="datetime-local" defaultValue={v.paidAt ?? nowLocal} max={nowLocal} />
        </Field>
        <Field label="Observação" htmlFor="notes" className="sm:col-span-2">
          <Input id="notes" name="notes" defaultValue={v.notes} placeholder="Ex.: parcela de dezembro" />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        Saldo em aberto: {formatMoney(balance)}. Pode receber só uma parte: o restante continua em aberto.
      </p>
      <Button type="submit" disabled={pending}>{pending ? "Registrando..." : "Registrar recebimento"}</Button>
    </form>
  );
}

export function InstallmentPlanForm({ chargeId, balance, today }: { chargeId: string; balance: number; today: string }) {
  const [state, action, pending] = useActionState(setInstallmentPlan.bind(null, chargeId), null as FormState);
  const [count, setCount] = useState(state?.fields?.count ?? "3");
  const each = balance / Math.max(1, Number(count) || 1);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Parcelas mensais" htmlFor="count">
          <Select id="count" name="count" value={count} onChange={(e) => setCount(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}x</option>
            ))}
          </Select>
        </Field>
        <Field label="Primeiro vencimento" htmlFor="firstDue">
          <DatePicker id="firstDue" name="firstDue" defaultValue={state?.fields?.firstDue ?? today} min={today} required />
        </Field>
      </div>
      <p className="text-xs text-slate-500">{count}x de cerca de {formatMoney(each)}, todo mês no mesmo dia.</p>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Salvando..." : "Combinar fiado"}</Button>
    </form>
  );
}

export function InvoiceForm({ chargeId, number, date }: { chargeId: string; number: string; date: string }) {
  const [state, action, pending] = useActionState(setInvoice.bind(null, chargeId), null as FormState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Número da NFS-e" htmlFor="invoiceNumber">
          <Input id="invoiceNumber" name="invoiceNumber" defaultValue={state?.fields?.invoiceNumber ?? number} />
        </Field>
        <Field label="Data de emissão" htmlFor="invoiceDate">
          <DatePicker id="invoiceDate" name="invoiceDate" defaultValue={state?.fields?.invoiceDate ?? date} />
        </Field>
      </div>
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>Salvar nota</Button>
    </form>
  );
}

export function ReasonForm({
  kind,
  id,
  label,
  confirm,
}: {
  kind: "cancel" | "reverse";
  id: string;
  label: string;
  confirm: string;
}) {
  const fn = kind === "cancel" ? cancelCharge : reversePayment;
  const [state, action, pending] = useActionState(fn.bind(null, id), null as FormState);
  const [open, setOpen] = useState(false);
  if (state?.success) return <p role="status" className="text-sm text-slate-600">{state.success}</p>;
  if (!open) {
    return (
      <Button type="button" variant="danger" size="sm" onClick={() => setOpen(true)}>{label}</Button>
    );
  }
  return (
    <form action={action} className="w-full space-y-2">
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <Textarea name="reason" aria-label="Motivo" placeholder="Motivo" required className="min-h-16" />
      <div className="flex gap-2">
        <Button type="submit" variant="danger" size="sm" disabled={pending}>{confirm}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Voltar</Button>
      </div>
    </form>
  );
}
