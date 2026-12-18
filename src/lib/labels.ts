import type { AdministrationRoute, AppointmentStatus, ProductCategory, Sex, Species, StockMovementType } from "@/generated/prisma/enums";

export const SPECIES_LABELS: Record<Species, string> = {
  CAO: "Cão",
  GATO: "Gato",
  AVE: "Ave",
  ROEDOR: "Roedor",
  REPTIL: "Réptil",
  OUTRO: "Outro",
};

export const SEX_LABELS: Record<Sex, string> = {
  MACHO: "Macho",
  FEMEA: "Fêmea",
  INDEFINIDO: "Não informado",
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  AGENDADA: "Agendada",
  CONFIRMADA: "Confirmada",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
  FALTOU: "Faltou",
};

export const STATUS_STYLES: Record<AppointmentStatus, string> = {
  AGENDADA: "bg-sky-50 text-sky-700 ring-sky-200",
  CONFIRMADA: "bg-violet-50 text-violet-700 ring-violet-200",
  CONCLUIDA: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CANCELADA: "bg-slate-100 text-slate-600 ring-slate-200",
  FALTOU: "bg-rose-50 text-rose-700 ring-rose-200",
};

/** Cores da agenda: o status aparece pela cor do cartão, não só por uma etiqueta. */
export const STATUS_COLORS: Record<AppointmentStatus, { dot: string; card: string; chip: string }> = {
  AGENDADA: {
    dot: "bg-sky-500",
    card: "border-sky-500 bg-sky-50 hover:bg-sky-100/70",
    chip: "bg-sky-100 text-sky-900 hover:bg-sky-200 border-sky-500",
  },
  CONFIRMADA: {
    dot: "bg-violet-500",
    card: "border-violet-500 bg-violet-50 hover:bg-violet-100/70",
    chip: "bg-violet-100 text-violet-900 hover:bg-violet-200 border-violet-500",
  },
  CONCLUIDA: {
    dot: "bg-emerald-500",
    card: "border-emerald-500 bg-emerald-50 hover:bg-emerald-100/70",
    chip: "bg-emerald-100 text-emerald-900 hover:bg-emerald-200 border-emerald-500",
  },
  CANCELADA: {
    dot: "bg-slate-400",
    card: "border-slate-300 bg-slate-50 hover:bg-slate-100 opacity-75",
    chip: "bg-slate-100 text-slate-500 line-through hover:bg-slate-200 border-slate-300",
  },
  FALTOU: {
    dot: "bg-rose-500",
    card: "border-rose-500 bg-rose-50 hover:bg-rose-100/70",
    chip: "bg-rose-100 text-rose-900 hover:bg-rose-200 border-rose-500",
  },
};

export const ROUTE_LABELS: Record<AdministrationRoute, string> = {
  ORAL: "Oral",
  INTRAVENOSA: "Intravenosa",
  INTRAMUSCULAR: "Intramuscular",
  SUBCUTANEA: "Subcutânea",
  TOPICA: "Tópica",
  OFTALMICA: "Oftálmica",
  OTOLOGICA: "Otológica",
  INALATORIA: "Inalatória",
  OUTRA: "Outra",
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  MEDICAMENTO: "Medicamento",
  VACINA: "Vacina",
  MATERIAL: "Material",
  OUTRO: "Outro",
};

export const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  ENTRADA: "Entrada",
  SAIDA: "Saída",
  AJUSTE: "Ajuste de inventário",
  APLICACAO: "Aplicado em atendimento",
};

export const CATEGORIES = Object.keys(CATEGORY_LABELS) as ProductCategory[];
export const SPECIES = Object.keys(SPECIES_LABELS) as Species[];
export const SEXES = Object.keys(SEX_LABELS) as Sex[];
export const STATUSES = Object.keys(STATUS_LABELS) as AppointmentStatus[];
export const ROUTES = Object.keys(ROUTE_LABELS) as AdministrationRoute[];

/** Decimal do Prisma (ou número) -> "12,5" */
export function formatDecimal(value: { toString(): string } | number | null | undefined, digits = 2) {
  if (value === null || value === undefined) return null;
  return Number(value.toString()).toLocaleString("pt-BR", { maximumFractionDigits: digits });
}
