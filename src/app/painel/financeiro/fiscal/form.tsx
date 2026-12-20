"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input, Select } from "@/components/ui/form";
import { TAX_REGIME_LABELS, TAX_REGIMES } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { saveFiscal } from "./actions";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-slate-200 pt-6 first-of-type:border-0 first-of-type:pt-0">
      <div>
        <legend className="font-semibold">{title}</legend>
        {hint && <p className="text-sm text-slate-500">{hint}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function FiscalForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState(saveFiscal, null as FormState);
  const v = { ...initial, ...state?.fields };
  const text = (name: string, label: string, props: React.ComponentProps<"input"> = {}) => (
    <Field label={label} htmlFor={name} className={props.className}>
      <Input id={name} name={name} defaultValue={v[name]} {...props} className={undefined} />
    </Field>
  );

  return (
    <form action={action} className="space-y-6">
      <FormMessage state={state} />
      <Section title="Empresa">
        {text("legalName", "Razão social", { className: "sm:col-span-2" })}
        {text("tradeName", "Nome fantasia")}
        {text("cnpj", "CNPJ", { placeholder: "00.000.000/0000-00", inputMode: "numeric" })}
        {text("municipalReg", "Inscrição municipal")}
        {text("stateReg", "Inscrição estadual (opcional)")}
      </Section>
      <Section title="Tributação" hint="Confirme os códigos e a alíquota com o contador: eles mudam conforme a cidade e o regime.">
        <Field label="Regime tributário" htmlFor="taxRegime">
          <Select id="taxRegime" name="taxRegime" defaultValue={v.taxRegime ?? ""}>
            <option value="">Não informado</option>
            {TAX_REGIMES.map((r) => (
              <option key={r} value={r}>{TAX_REGIME_LABELS[r]}</option>
            ))}
          </Select>
        </Field>
        {text("cnae", "CNAE principal", { placeholder: "7500-1/00" })}
        {text("serviceCode", "Código do serviço (lista municipal)", { placeholder: "5.01" })}
        {text("issRate", "Alíquota de ISS (%)", { placeholder: "2,00", inputMode: "decimal" })}
      </Section>
      <Section title="Dados para a nota">
        {text("fiscalAddress", "Endereço fiscal", { className: "sm:col-span-2" })}
        {text("fiscalEmail", "E-mail", { type: "email" })}
        {text("fiscalPhone", "Telefone", { inputMode: "tel" })}
      </Section>
      <Section title="Responsáveis">
        {text("techName", "Responsável técnico (veterinário)")}
        {text("techCrmv", "CRMV do responsável", { placeholder: "SP 12345" })}
        {text("accountantName", "Contador ou escritório")}
        {text("accountantEmail", "E-mail do contador", { type: "email" })}
        {text("accountantPhone", "Telefone do contador", { inputMode: "tel" })}
      </Section>
      <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Salvar dados fiscais"}</Button>
    </form>
  );
}
