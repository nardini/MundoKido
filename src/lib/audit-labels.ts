import type { AuditAction } from "@/generated/prisma/enums";
import { EMPLOYMENT_LABELS, METHOD_LABELS, TAX_REGIME_LABELS, CHARGE_STATUS_LABELS } from "@/lib/finance-labels";
import { CATEGORY_LABELS, SEX_LABELS, SPECIES_LABELS, STATUS_LABELS } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/roles";

/** Tipos de item que aparecem no log de auditoria. */
export const AUDIT_ENTITIES = {
  clinica: "Clínica",
  usuario: "Equipe",
  sessao: "Acesso",
  tutor: "Tutor",
  pet: "Pet",
  consulta: "Agenda",
  prontuario: "Prontuário",
  produto: "Produto",
  estoque: "Estoque",
  horario: "Horários",
  cobranca: "Cobrança",
  recebimento: "Recebimento",
  servico: "Serviço",
  fiscal: "Dados fiscais",
  folha: "Folha",
  conta: "Conta a pagar",
  vacina: "Vacina",
  portal: "Portal do tutor",
} as const;

export type AuditEntity = keyof typeof AUDIT_ENTITIES;

export function isAuditEntity(value: unknown): value is AuditEntity {
  return typeof value === "string" && value in AUDIT_ENTITIES;
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CRIAR: "Criou",
  EDITAR: "Editou",
  EXCLUIR: "Excluiu",
  STATUS: "Mudou situação",
  ENTRAR: "Entrou",
  IMPRIMIR: "Imprimiu",
};

export const AUDIT_ACTION_STYLES: Record<AuditAction, string> = {
  CRIAR: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  EDITAR: "bg-sky-50 text-sky-700 ring-sky-200",
  EXCLUIR: "bg-rose-50 text-rose-700 ring-rose-200",
  STATUS: "bg-amber-50 text-amber-800 ring-amber-200",
  ENTRAR: "bg-slate-100 text-slate-600 ring-slate-200",
  IMPRIMIR: "bg-violet-50 text-violet-700 ring-violet-200",
};

export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABELS) as AuditAction[];

/** Página do painel onde o item pode ser aberto, quando existe. */
export function auditEntityHref(entity: string, entityId: string | null): string | null {
  if (!entityId) return null;
  switch (entity) {
    case "tutor":
    case "portal": // o item é a ficha do tutor
      return `/painel/tutores/${entityId}`;
    case "pet":
      return `/painel/pets/${entityId}`;
    case "consulta":
      return `/painel/agenda/${entityId}`;
    case "prontuario":
      return `/painel/prontuario/${entityId}`;
    case "produto":
    case "estoque":
      return `/painel/estoque/${entityId}`;
    case "vacina":
      return `/painel/vacinas/${entityId}`;
    case "usuario":
      return `/painel/usuarios/${entityId}`;
    case "cobranca":
    case "recebimento":
      return `/painel/financeiro/cobrancas/${entityId}`;
    case "folha":
      return `/painel/financeiro/folha/${entityId}`;
    default:
      return null;
  }
}

/** Valores de lista (enums) que aparecem nas mudanças, por campo. */
const VALUE_LABELS: Record<string, Record<string, string>> = {
  species: SPECIES_LABELS,
  sex: SEX_LABELS,
  role: ROLE_LABELS,
  category: CATEGORY_LABELS,
  employmentType: EMPLOYMENT_LABELS,
  taxRegime: TAX_REGIME_LABELS,
  paidMethod: METHOD_LABELS,
  // "status" vale para consultas e cobranças: junta os dois.
  status: { ...STATUS_LABELS, ...CHARGE_STATUS_LABELS },
};

const MONEY_FIELDS = new Set(["salePrice", "price", "discount", "baseSalary"]);

/**
 * Deixa um valor guardado no log legível: datas no formato brasileiro, listas pelo nome,
 * dinheiro com R$. `names` traduz ids (veterinário, pet) para nomes.
 */
export function formatAuditValue(
  field: string,
  value: string | null,
  options: { timeZone?: string; names?: Map<string, string> } = {},
): string {
  if (value === null) return "—";
  const label = VALUE_LABELS[field]?.[value];
  if (label) return label;
  if (options.names?.has(value)) return options.names.get(value)!;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split("-").reverse().join("/");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("pt-BR", { timeZone: options.timeZone ?? "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(date);
    }
  }
  if (MONEY_FIELDS.has(field) && Number.isFinite(Number(value))) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
  }
  return value;
}
