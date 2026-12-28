"use client";

import { useState } from "react";
import { isValidEmail, maskCep, maskCpf, maskEmail, maskPhone } from "@/lib/documents";
import { Input } from "./form";

const MASKS = { cpf: maskCpf, phone: maskPhone, cep: maskCep, email: maskEmail } as const;

const DEFAULTS = {
  cpf: { inputMode: "numeric", placeholder: "000.000.000-00", maxLength: 14 },
  phone: { inputMode: "tel", type: "tel", placeholder: "(11) 90000-0000", maxLength: 15 },
  cep: { inputMode: "numeric", placeholder: "00000-000", maxLength: 9 },
  email: { inputMode: "email", type: "email", placeholder: "nome@exemplo.com", autoCapitalize: "none" },
} as const;

type Props = Omit<React.ComponentProps<"input">, "value" | "defaultValue" | "onChange"> & {
  mask: keyof typeof MASKS;
  defaultValue?: string;
  /** Use junto com onValueChange quando o valor for controlado por fora (ex.: CEP com busca). */
  value?: string;
  onValueChange?: (value: string) => void;
};

/** Campo que formata o valor enquanto a pessoa digita (CPF, telefone, CEP e e-mail). */
export function MaskedInput({ mask, defaultValue, value, onValueChange, onBlur, ...props }: Props) {
  const format = MASKS[mask];
  const [own, setOwn] = useState(() => format(defaultValue ?? ""));
  const [touched, setTouched] = useState(false);
  const current = value ?? own;
  const invalidEmail = mask === "email" && touched && current !== "" && !isValidEmail(current);

  return (
    <>
      <Input
        {...DEFAULTS[mask]}
        {...props}
        value={current}
        aria-invalid={invalidEmail || undefined}
        onChange={(event) => {
          const next = format(event.target.value);
          setOwn(next);
          onValueChange?.(next);
        }}
        onBlur={(event) => {
          setTouched(true);
          onBlur?.(event);
        }}
      />
      {invalidEmail && <p className="mt-1 text-xs text-amber-700">Confira o e-mail: falta o @ ou o domínio (ex.: nome@gmail.com).</p>}
    </>
  );
}
