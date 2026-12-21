import { z } from "zod";
import { formatCep, onlyDigits, UFS } from "./documents";
import { parseMoney } from "./finance-labels";

/** Texto opcional: string vazia vira null. */
export const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional()
  .transform((value) => value ?? null);

/** Número decimal opcional digitado com vírgula ou ponto ("12,5"). */
export const optionalDecimal = (label: string, max = 1000) =>
  z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const number = Number(value.replace(",", "."));
      if (!Number.isFinite(number) || number < 0 || number > max) {
        ctx.addIssue({ code: "custom", message: `${label} inválido.` });
        return z.NEVER;
      }
      return number;
    });

/** Copia os campos de texto do formulário para devolver em caso de erro. */
export function formFields(formData: FormData, names: string[]) {
  return Object.fromEntries(names.map((name) => [name, String(formData.get(name) ?? "")]));
}

/** Valor em reais opcional ("1.234,56"): vazio vira null. */
export const optionalMoney = (label: string, max = 1_000_000) =>
  z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const number = parseMoney(value);
      if (number === null || number < 0 || number > max) {
        ctx.addIssue({ code: "custom", message: `${label} inválido.` });
        return z.NEVER;
      }
      return number;
    });

/** Valor em reais obrigatório e maior que zero. */
export const requiredMoney = (label: string, max = 1_000_000) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const number = parseMoney(value);
      if (number === null || number <= 0 || number > max) {
        ctx.addIssue({ code: "custom", message: `Informe ${label} maior que zero.` });
        return z.NEVER;
      }
      return number;
    });

/** UF opcional (sigla de um estado brasileiro). */
export const optionalUf = optionalText
  .refine((v) => !v || (UFS as readonly string[]).includes(v.toUpperCase()), "UF inválida.")
  .transform((v) => v?.toUpperCase() ?? null);

/** Campos de endereço com CEP (os mesmos de AddressFields). */
export const addressShape = {
  zipCode: optionalText
    .refine((v) => !v || onlyDigits(v).length === 8, "CEP inválido.")
    .transform((v) => (v ? formatCep(v) : null)),
  street: optionalText,
  addressNumber: optionalText,
  complement: optionalText,
  district: optionalText,
  city: optionalText,
  state: optionalUf,
};

export const ADDRESS_FIELDS = ["zipCode", "street", "addressNumber", "complement", "district", "city", "state"];

type AddressParts = {
  zipCode?: string | null;
  street?: string | null;
  addressNumber?: string | null;
  complement?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
};

/** Endereço em uma linha: "Rua X, 123, apto 4 - Bairro, Cidade/UF - CEP 00000-000". */
export function composeAddress(a: AddressParts) {
  const street = [a.street, a.addressNumber, a.complement].filter(Boolean).join(", ");
  const place = [a.city, a.state].filter(Boolean).join("/");
  const parts = [street, [a.district, place].filter(Boolean).join(", "), a.zipCode && `CEP ${a.zipCode}`].filter(Boolean);
  return parts.length ? parts.join(" - ") : null;
}
