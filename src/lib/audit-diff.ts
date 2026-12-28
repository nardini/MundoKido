/**
 * Comparação "antes x depois" usada pelo log de auditoria.
 * Fica separada (sem banco, sem Next) para poder ser testada sozinha.
 */

export type AuditChange = { field: string; label: string; from: string | null; to: string | null };

/** Campos cujo valor nunca vai para o log: só fica registrado que mudou. */
export const HIDDEN_FIELDS = new Set(["password", "bankName", "bankAgency", "bankAccount", "pixKey"]);
export const HIDDEN_VALUE = "(alterado)";

/** Nomes amigáveis dos campos mais comuns. Campos sem nome aqui aparecem com o nome técnico. */
export const FIELD_LABELS: Record<string, string> = {
  name: "Nome",
  phone: "Telefone",
  email: "E-mail",
  cpf: "CPF",
  rg: "RG",
  address: "Endereço",
  notes: "Observações",
  species: "Espécie",
  sex: "Sexo",
  breed: "Raça",
  color: "Pelagem",
  birthDate: "Nascimento",
  weightKg: "Peso (kg)",
  neutered: "Castrado",
  active: "Ativo",
  petId: "Pet",
  vetId: "Veterinário",
  startsAt: "Data e horário",
  durationMin: "Duração (min)",
  reason: "Motivo",
  status: "Situação",
  role: "Perfil",
  crmv: "CRMV",
  crmvUf: "UF do CRMV",
  specialty: "Especialidade",
  hiredAt: "Admissão",
  emergencyName: "Contato de emergência",
  emergencyPhone: "Telefone de emergência",
  emergencyRelation: "Parentesco",
  zipCode: "CEP",
  street: "Rua",
  addressNumber: "Número",
  complement: "Complemento",
  district: "Bairro",
  city: "Cidade",
  state: "UF",
  category: "Categoria",
  activeIngredient: "Princípio ativo",
  presentation: "Apresentação",
  unit: "Unidade",
  minStock: "Estoque mínimo",
  salePrice: "Preço de venda",
  price: "Preço",
  isDefault: "Serviço padrão",
  discount: "Desconto",
  invoiceNumber: "Nota fiscal",
  invoiceDate: "Data da nota",
  employmentType: "Vínculo",
  baseSalary: "Salário base",
  payDay: "Dia de pagamento",
  bankName: "Banco",
  bankAgency: "Agência",
  bankAccount: "Conta",
  pixKey: "Chave Pix",
  open: "Aberto",
  opensAt: "Abre às",
  closesAt: "Fecha às",
  note: "Motivo",
  appliedAt: "Data da aplicação",
  nextDoseAt: "Reforço",
  lot: "Lote",
  manufacturer: "Fabricante",
  external: "Aplicada em outra clínica",
  externalPlace: "Local da aplicação",
  onlineBooking: "Agendamento online",
  bookingLeadHours: "Antecedência mínima (h)",
  paidAt: "Pago em",
  paidMethod: "Forma de pagamento",
  legalName: "Razão social",
  tradeName: "Nome fantasia",
  cnpj: "CNPJ",
  municipalReg: "Inscrição municipal",
  stateReg: "Inscrição estadual",
  taxRegime: "Regime tributário",
  cnae: "CNAE",
  serviceCode: "Código do serviço",
  issRate: "Alíquota de ISS",
  fiscalAddress: "Endereço fiscal",
  fiscalEmail: "E-mail fiscal",
  fiscalPhone: "Telefone fiscal",
  techName: "Responsável técnico",
  techCrmv: "CRMV do responsável",
  accountantName: "Contador",
  accountantEmail: "E-mail do contador",
  accountantPhone: "Telefone do contador",
};

const isMidnightUtc = (date: Date) =>
  date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;

/** Converte um valor do banco ou do formulário em texto comparável (vazio vira null). */
export function auditValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return isMidnightUtc(value) ? value.toISOString().slice(0, 10) : value.toISOString();
  }
  if (typeof value === "boolean") return value ? "sim" : "não";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "string") {
    const text = value.trim();
    return text === "" ? null : text;
  }
  // Prisma.Decimal e parecidos: "12.50" e 12.5 precisam dar o mesmo texto.
  if (typeof value === "object" && "toString" in value && typeof value.toString === "function") {
    const text = value.toString();
    const number = Number(text);
    return text !== "" && Number.isFinite(number) ? String(number) : text;
  }
  return JSON.stringify(value);
}

/**
 * Lista o que mudou entre `before` e `after`. Só compara as chaves de `after`
 * (o que o formulário salvou), ou as de `fields` quando informado.
 */
export function diffChanges(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown>,
  fields: string[] = Object.keys(after),
): AuditChange[] {
  const changes: AuditChange[] = [];
  for (const field of fields) {
    if (!(field in after)) continue;
    const from = auditValue(before?.[field]);
    const to = auditValue(after[field]);
    if (from === to) continue;
    const hidden = HIDDEN_FIELDS.has(field);
    changes.push({
      field,
      label: FIELD_LABELS[field] ?? field,
      from: hidden && from !== null ? HIDDEN_VALUE : from,
      to: hidden && to !== null ? HIDDEN_VALUE : to,
    });
  }
  return changes;
}

/** Lê com segurança a lista de mudanças guardada no banco (coluna JSON). */
export function parseChanges(value: unknown): AuditChange[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (c): c is AuditChange =>
      typeof c === "object" && c !== null && typeof (c as AuditChange).field === "string" && typeof (c as AuditChange).label === "string",
  );
}
