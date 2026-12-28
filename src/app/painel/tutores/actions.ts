"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { formatCpf, formatPhone, isValidCpf, onlyDigits } from "@/lib/documents";
import type { FormState } from "@/lib/form-state";
import { ADDRESS_FIELDS, addressShape, composeAddress, formFields, optionalDecimal, optionalText } from "@/lib/forms";
import { SEXES, SPECIES } from "@/lib/labels";
import { requireClinicUser } from "@/lib/session";

const tutorSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do tutor."),
  phone: z
    .string()
    .trim()
    .refine((v) => onlyDigits(v).length >= 10, "Informe um telefone válido com DDD.")
    .transform(formatPhone),
  email: z
    .union([z.literal(""), z.email("Informe um e-mail válido.")])
    .transform((v) => (v ? v.toLowerCase() : null)),
  cpf: optionalText
    .refine((v) => !v || isValidCpf(v), "CPF inválido. Confira os números.")
    .transform((v) => (v ? formatCpf(v) : null)),
  ...addressShape,
  notes: optionalText,
});

/** Procura outro tutor da clínica com o mesmo CPF, e-mail, ou nome e telefone. */
async function findDuplicateTutor(
  clinicId: string,
  tutorId: string | null,
  data: { name: string; phone: string; email: string | null; cpf: string | null },
) {
  const others = await db.tutor.findMany({
    where: {
      clinicId,
      id: tutorId ? { not: tutorId } : undefined,
      OR: [
        ...(data.cpf ? [{ cpf: { not: null } }] : []),
        ...(data.email ? [{ email: { equals: data.email, mode: "insensitive" as const } }] : []),
        { name: { equals: data.name, mode: "insensitive" as const } },
      ],
    },
    select: { name: true, cpf: true, email: true, phone: true },
  });
  const cpf = data.cpf && onlyDigits(data.cpf);
  const byCpf = cpf && others.find((t) => t.cpf && onlyDigits(t.cpf) === cpf);
  if (byCpf) return `Já existe um tutor com este CPF: ${byCpf.name}.`;
  const byEmail = data.email && others.find((t) => t.email?.toLowerCase() === data.email);
  if (byEmail) return `Já existe um tutor com este e-mail: ${byEmail.name}.`;
  const byNamePhone = others.find(
    (t) => t.name.toLowerCase() === data.name.toLowerCase() && onlyDigits(t.phone) === onlyDigits(data.phone),
  );
  if (byNamePhone) return `${byNamePhone.name} já está cadastrado(a) com este telefone.`;
  return null;
}

const TUTOR_FIELDS = ["name", "phone", "email", "cpf", ...ADDRESS_FIELDS, "notes"];

/** Cria (tutorId null) ou atualiza um tutor da clínica de quem está logado. */
export async function saveTutor(tutorId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, TUTOR_FIELDS);
  const parsed = tutorSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  const duplicate = await findDuplicateTutor(user.clinicId, tutorId, parsed.data);
  if (duplicate) return { error: duplicate, fields };
  const data = { ...parsed.data, address: composeAddress(parsed.data) };

  if (tutorId) {
    const before = await db.tutor.findFirst({ where: { id: tutorId, clinicId: user.clinicId } });
    if (!before) return { error: "Tutor não encontrado." };
    await db.tutor.update({ where: { id: before.id }, data });
    await audit(user, {
      action: "EDITAR",
      entity: "tutor",
      entityId: before.id,
      summary: `Editou o tutor ${parsed.data.name}`,
      changes: diffChanges(before, data),
    });
    revalidatePath(`/painel/tutores/${tutorId}`);
    return { success: "Dados do tutor salvos.", fields };
  }

  const tutor = await db.tutor.create({ data: { ...data, clinicId: user.clinicId } });
  await audit(user, { action: "CRIAR", entity: "tutor", entityId: tutor.id, summary: `Cadastrou o tutor ${tutor.name}` });
  redirect(`/painel/tutores/${tutor.id}?novo=1`);
}

const petSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do pet."),
  species: z.enum(SPECIES, "Escolha a espécie."),
  sex: z.enum(SEXES),
  breed: optionalText,
  color: optionalText,
  birthDate: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime()) || date > new Date()) {
        ctx.addIssue({ code: "custom", message: "Data de nascimento inválida." });
        return z.NEVER;
      }
      return date;
    }),
  weightKg: optionalDecimal("Peso", 2000),
  neutered: z.string().optional().transform((value) => value === "on"),
  notes: optionalText,
});

const PET_FIELDS = ["name", "species", "sex", "breed", "color", "birthDate", "weightKg", "notes"];

/** Cria um pet para o tutor (petId null) ou atualiza um pet existente. */
export async function savePet(
  target: { tutorId: string; petId: string | null },
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireClinicUser();
  const fields = formFields(formData, PET_FIELDS);
  const parsed = petSchema.safeParse({ ...fields, neutered: formData.get("neutered") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  const tutor = await db.tutor.findFirst({ where: { id: target.tutorId, clinicId: user.clinicId }, select: { id: true } });
  if (!tutor) return { error: "Tutor não encontrado." };

  const samePet = await db.pet.findFirst({
    where: {
      tutorId: tutor.id,
      clinicId: user.clinicId,
      name: { equals: parsed.data.name, mode: "insensitive" },
      id: target.petId ? { not: target.petId } : undefined,
    },
    select: { name: true },
  });
  if (samePet) return { error: `Este tutor já tem um pet chamado ${samePet.name}.`, fields };

  if (target.petId) {
    const before = await db.pet.findFirst({ where: { id: target.petId, clinicId: user.clinicId } });
    if (!before) return { error: "Pet não encontrado." };
    await db.pet.update({ where: { id: before.id }, data: parsed.data });
    await audit(user, {
      action: "EDITAR",
      entity: "pet",
      entityId: before.id,
      summary: `Editou o pet ${parsed.data.name}`,
      changes: diffChanges(before, parsed.data),
    });
    revalidatePath(`/painel/pets/${target.petId}`);
    return { success: "Dados do pet salvos.", fields };
  }

  const pet = await db.pet.create({ data: { ...parsed.data, tutorId: tutor.id, clinicId: user.clinicId } });
  await audit(user, { action: "CRIAR", entity: "pet", entityId: pet.id, summary: `Cadastrou o pet ${pet.name}` });
  revalidatePath(`/painel/tutores/${tutor.id}`);
  return { success: `${parsed.data.name} foi cadastrado(a).` };
}

/** Marca um pet como inativo (falecido ou não atendido mais) ou reativa. */
export async function togglePetActive(formData: FormData) {
  const user = await requireClinicUser();
  const petId = z.string().min(1).parse(formData.get("petId"));
  const pet = await db.pet.findFirst({ where: { id: petId, clinicId: user.clinicId } });
  if (!pet) return;
  await db.pet.update({ where: { id: pet.id }, data: { active: !pet.active } });
  await audit(user, {
    action: "STATUS",
    entity: "pet",
    entityId: pet.id,
    summary: pet.active ? `Marcou o pet ${pet.name} como inativo` : `Reativou o pet ${pet.name}`,
    changes: diffChanges(pet, { active: !pet.active }),
  });
  revalidatePath(`/painel/pets/${pet.id}`);
  revalidatePath(`/painel/tutores/${pet.tutorId}`);
}
