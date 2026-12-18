import { z } from "zod";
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
