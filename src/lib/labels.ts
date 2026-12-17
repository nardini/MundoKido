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
  CONFIRMADA: "bg-teal-50 text-teal-700 ring-teal-200",
  CONCLUIDA: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CANCELADA: "bg-slate-100 text-slate-600 ring-slate-200",
  FALTOU: "bg-amber-50 text-amber-800 ring-amber-200",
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
