"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { CLINIC_ROLES } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { createUserWithPassword, revokeUserSessions, setUserPassword } from "@/lib/users";

import type { FormState } from "@/lib/form-state";

const createSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome."),
  email: z.email("Informe um e-mail válido."),
  role: z.enum(CLINIC_ROLES, "Escolha um perfil."),
  password: z.string().min(8, "A senha provisória precisa ter pelo menos 8 caracteres."),
});

export async function createTeamMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  const fields = { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? ""), role: String(formData.get("role") ?? "") };
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };

  try {
    await createUserWithPassword({ ...parsed.data, clinicId: admin.clinicId });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível criar o usuário.", fields };
  }
  revalidatePath("/painel/usuarios");
  return { success: `${parsed.data.name} foi adicionado(a) à equipe.` };
}

/** Busca um usuário da mesma clínica do administrador (nunca de outra clínica). */
async function findMember(clinicId: string, userId: string) {
  return db.user.findFirst({ where: { id: userId, clinicId } });
}

const roleSchema = z.object({ userId: z.string().min(1), role: z.enum(CLINIC_ROLES) });

export async function changeRole(formData: FormData) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const { userId, role } = roleSchema.parse(Object.fromEntries(formData));
  if (userId === admin.id) return; // o administrador não rebaixa a si mesmo
  const member = await findMember(admin.clinicId, userId);
  if (!member) return;
  await db.user.update({ where: { id: member.id }, data: { role } });
  revalidatePath("/painel/usuarios");
}

export async function toggleActive(formData: FormData) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const userId = z.string().min(1).parse(formData.get("userId"));
  if (userId === admin.id) return;
  const member = await findMember(admin.clinicId, userId);
  if (!member) return;
  await db.user.update({ where: { id: member.id }, data: { active: !member.active } });
  if (member.active) await revokeUserSessions(member.id);
  revalidatePath("/painel/usuarios");
}

const passwordSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(8, "A nova senha precisa ter pelo menos 8 caracteres."),
});

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const member = await findMember(admin.clinicId, parsed.data.userId);
  if (!member) return { error: "Usuário não encontrado." };

  await setUserPassword(member.id, parsed.data.password);
  await revokeUserSessions(member.id);
  return { success: "Senha alterada." };
}
