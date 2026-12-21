import type {
  ChargeStatus,
  EmploymentType,
  ExpenseCategory,
  PaymentMethod,
  TaxRegime,
} from "@/generated/prisma/enums";

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  DINHEIRO: "Dinheiro",
  PIX: "PIX",
  CARTAO_DEBITO: "Cartão de débito",
  CARTAO_CREDITO: "Cartão de crédito à vista",
  CARTAO_CREDITO_PARCELADO: "Cartão de crédito parcelado",
  TRANSFERENCIA: "Transferência",
  OUTRO: "Outro",
};
export const METHODS = Object.keys(METHOD_LABELS) as PaymentMethod[];

export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = {
  ABERTA: "Em aberto",
  PARCIAL: "Parcial",
  PAGA: "Paga",
  CANCELADA: "Cancelada",
};
export const CHARGE_STATUS_STYLES: Record<ChargeStatus, string> = {
  ABERTA: "bg-amber-50 text-amber-800 ring-amber-200",
  PARCIAL: "bg-sky-50 text-sky-800 ring-sky-200",
  PAGA: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  CANCELADA: "bg-slate-100 text-slate-500 ring-slate-200",
};

export const TAX_REGIME_LABELS: Record<TaxRegime, string> = {
  MEI: "MEI",
  SIMPLES_NACIONAL: "Simples Nacional",
  LUCRO_PRESUMIDO: "Lucro Presumido",
  LUCRO_REAL: "Lucro Real",
};
export const TAX_REGIMES = Object.keys(TAX_REGIME_LABELS) as TaxRegime[];

export const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  CLT: "CLT",
  PJ: "Prestador PJ",
  AUTONOMO: "Autônomo (RPA)",
  ESTAGIO: "Estágio",
};
export const EMPLOYMENT_TYPES = Object.keys(EMPLOYMENT_LABELS) as EmploymentType[];

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "R$ 1.234,56" */
export function formatMoney(value: { toString(): string } | number | null | undefined) {
  return money.format(value == null ? 0 : Number(value.toString()));
}

/** Valor digitado ("1.234,56", "80", "80.5") -> número com 2 casas, ou null se inválido. */
export function parseMoney(value: string | null | undefined): number | null {
  if (value == null) return null;
  let text = value.replace(/[R$\s]/g, "");
  if (!text) return null;
  if (text.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "").replace(",", ".");
  const number = Number(text);
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
}

/** Valor para um campo de texto: 80 -> "80,00". */
export function moneyInput(value: { toString(): string } | number | null | undefined) {
  if (value == null) return "";
  return Number(value.toString()).toFixed(2).replace(".", ",");
}

export function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/** "2026-12" -> "Dezembro de 2026" */
export function formatMonth(month: string) {
  const [year, m] = month.split("-").map(Number);
  const text = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, m - 1, 1)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const UNITS = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const TEENS = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function upTo999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) parts.push(TEENS[rest - 10]);
  else {
    const t = Math.floor(rest / 10);
    const u = rest % 10;
    if (t) parts.push(TENS[t]);
    if (u) parts.push(UNITS[u]);
  }
  return parts.join(" e ");
}

function integerInWords(n: number): string {
  if (n === 0) return "zero";
  const groups: [number, string, string][] = [
    [1_000_000_000, "bilhão", "bilhões"],
    [1_000_000, "milhão", "milhões"],
    [1_000, "mil", "mil"],
  ];
  const parts: string[] = [];
  let rest = n;
  for (const [size, one, many] of groups) {
    const count = Math.floor(rest / size);
    rest %= size;
    if (!count) continue;
    parts.push(size === 1000 && count === 1 ? "mil" : `${upTo999(count)} ${count === 1 ? one : many}`);
  }
  if (rest) parts.push(upTo999(rest));
  // "mil e cem", "dois mil e trinta", "mil duzentos e dez"
  if (parts.length > 1 && (rest < 100 || rest % 100 === 0)) {
    const last = parts.pop()!;
    return `${parts.join(" ")} e ${last}`;
  }
  return parts.join(" ");
}

/** Valor por extenso, para o recibo: 1234.5 -> "mil duzentos e trinta e quatro reais e cinquenta centavos". */
export function moneyInWords(value: number) {
  const cents = Math.round(value * 100);
  const reais = Math.floor(cents / 100);
  const centavos = cents % 100;
  const parts: string[] = [];
  if (reais) {
    const words = integerInWords(reais);
    const de = reais % 1_000_000 === 0 ? " de" : "";
    parts.push(`${words}${de} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos) parts.push(`${integerInWords(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  return parts.length ? parts.join(" e ") : "zero real";
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  ALUGUEL: "Aluguel",
  FORNECEDORES: "Fornecedores",
  CONTAS_CONSUMO: "Água, luz e internet",
  IMPOSTOS: "Impostos e taxas",
  SERVICOS: "Serviços (contador, limpeza...)",
  MANUTENCAO: "Manutenção",
  MARKETING: "Marketing",
  OUTROS: "Outros",
};
export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

/** "2026-12" deslocado em N meses. */
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** Primeiro dia do mês e primeiro dia do mês seguinte, como datas puras (UTC). */
export function monthBounds(month: string) {
  return { start: new Date(`${month}-01T00:00:00Z`), end: new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`) };
}
