import { z } from "zod";
import { formatCep, formatCpf, formatPhone, isValidCpf, onlyDigits, UFS } from "@/lib/documents";
import { optionalText } from "@/lib/forms";
import { CLINIC_ROLES } from "@/lib/roles";

const optionalDate = (label: string) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) {
        ctx.addIssue({ code: "custom", message: `${label} inválida.` });
        return z.NEVER;
      }
      return date;
    });

const optionalPhone = (label: string) =>
  optionalText
    .refine((v) => !v || onlyDigits(v).length >= 10, `${label}: informe o número com DDD.`)
    .transform((v) => (v ? formatPhone(v) : null));

const optionalUf = optionalText.refine((v) => !v || (UFS as readonly string[]).includes(v.toUpperCase()), "UF inválida.");

/** Ficha completa de uma pessoa da equipe. */
export const memberSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome completo."),
    email: z.email("Informe um e-mail válido.").transform((v) => v.trim().toLowerCase()),
    role: z.enum(CLINIC_ROLES, "Escolha um perfil."),
    cpf: z
      .string()
      .trim()
      .min(1, "Informe o CPF.")
      .refine(isValidCpf, "CPF inválido. Confira os números.")
      .transform(formatCpf),
    rg: optionalText,
    birthDate: optionalDate("Data de nascimento"),
    phone: z
      .string()
      .trim()
      .refine((v) => onlyDigits(v).length >= 10, "Informe o celular com DDD.")
      .transform(formatPhone),
    crmv: optionalText.transform((v) => (v ? onlyDigits(v) || v : null)),
    crmvUf: optionalUf.transform((v) => v?.toUpperCase() ?? null),
    specialty: optionalText,
    hiredAt: optionalDate("Data de admissão"),
    emergencyName: optionalText,
    emergencyRelation: optionalText,
    emergencyPhone: optionalPhone("Telefone de emergência"),
    zipCode: optionalText
      .refine((v) => !v || onlyDigits(v).length === 8, "CEP inválido.")
      .transform((v) => (v ? formatCep(v) : null)),
    street: optionalText,
    addressNumber: optionalText,
    complement: optionalText,
    district: optionalText,
    city: optionalText,
    state: optionalUf.transform((v) => v?.toUpperCase() ?? null),
    notes: optionalText,
  })
  .superRefine((value, ctx) => {
    if (value.role === "VETERINARIO" && (!value.crmv || !value.crmvUf)) {
      ctx.addIssue({ code: "custom", message: "Para veterinários, informe o CRMV e a UF do registro." });
    }
    if (value.emergencyName && !value.emergencyPhone) {
      ctx.addIssue({ code: "custom", message: "Informe o telefone do contato de emergência." });
    }
  });

export type MemberData = z.infer<typeof memberSchema>;

export const MEMBER_FIELDS = [
  "name", "email", "role", "cpf", "rg", "birthDate", "phone", "crmv", "crmvUf", "specialty", "hiredAt",
  "emergencyName", "emergencyRelation", "emergencyPhone", "zipCode", "street", "addressNumber", "complement",
  "district", "city", "state", "notes",
];
