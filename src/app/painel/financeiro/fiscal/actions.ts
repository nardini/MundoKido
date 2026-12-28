"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatCnpj, formatPhone, isValidCnpj } from "@/lib/documents";
import { TAX_REGIMES } from "@/lib/finance-labels";
import type { FormState } from "@/lib/form-state";
import { formFields, optionalDecimal, optionalText } from "@/lib/forms";
import { requireClinicUser } from "@/lib/session";
import { FISCAL_FIELDS } from "./fields";


const email = optionalText.refine((v) => v === null || z.email().safeParse(v).success, "E-mail inválido.");

const schema = z.object({
  legalName: optionalText,
  tradeName: optionalText,
  cnpj: optionalText.refine((v) => v === null || isValidCnpj(v), "CNPJ inválido.").transform((v) => (v ? formatCnpj(v) : null)),
  municipalReg: optionalText,
  stateReg: optionalText,
  taxRegime: z.union([z.literal(""), z.enum(TAX_REGIMES)]).transform((v) => (v === "" ? null : v)),
  cnae: optionalText,
  serviceCode: optionalText,
  issRate: optionalDecimal("Alíquota de ISS", 100),
  fiscalAddress: optionalText,
  fiscalEmail: email,
  fiscalPhone: optionalText.transform((v) => (v ? formatPhone(v) : null)),
  techName: optionalText,
  techCrmv: optionalText,
  accountantName: optionalText,
  accountantEmail: email,
  accountantPhone: optionalText.transform((v) => (v ? formatPhone(v) : null)),
});

export async function saveFiscal(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, FISCAL_FIELDS);
  const parsed = schema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const before = await db.clinicFiscal.findUnique({ where: { clinicId: user.clinicId } });
  await db.clinicFiscal.upsert({
    where: { clinicId: user.clinicId },
    create: { ...parsed.data, clinicId: user.clinicId },
    update: parsed.data,
  });
  await audit(user, {
    action: before ? "EDITAR" : "CRIAR",
    entity: "fiscal",
    summary: "Editou os dados fiscais da clínica",
    changes: diffChanges(before, parsed.data),
  });
  revalidatePath("/painel/financeiro/fiscal");
  return { success: "Dados fiscais salvos.", fields };
}
