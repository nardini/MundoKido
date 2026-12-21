"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import { isDemoAccount } from "@/lib/demo";
import { onlyDigits } from "@/lib/documents";
import { formFields } from "@/lib/forms";
import { CLINIC_ROLES, ROLE_LABELS } from "@/lib/roles";
import { requireClinicUser } from "@/lib/session";
import { createUserWithPassword, revokeUserSessions, setUserPassword } from "@/lib/users";

import type { FormState } from "@/lib/form-state";
import { MEMBER_FIELDS, memberSchema, type MemberData } from "./schema";

const passwordField = z.string().min(8, "A senha provisória precisa ter pelo menos 8 caracteres.");

/** Procura outra pessoa com o mesmo e-mail (em qualquer clínica), CPF ou CRMV (na clínica). */
async function findDuplicateMember(clinicId: string, userId: string | null, data: MemberData) {
  const others = await db.user.findMany({
    where: {
      id: userId ? { not: userId } : undefined,
      OR: [
        { email: data.email },
        { clinicId, cpf: { not: null } },
        ...(data.crmv ? [{ clinicId, crmv: { not: null } }] : []),
      ],
    },
    select: { name: true, email: true, cpf: true, crmv: true, crmvUf: true, clinicId: true },
  });
  if (others.some((u) => u.email === data.email)) return "Já existe um usuário com este e-mail.";
  const cpf = onlyDigits(data.cpf);
  const byCpf = others.find((u) => u.clinicId === clinicId && u.cpf && onlyDigits(u.cpf) === cpf);
  if (byCpf) return `Este CPF já está cadastrado para ${byCpf.name}.`;
  const byCrmv = data.crmv && others.find((u) => u.clinicId === clinicId && u.crmv === data.crmv && u.crmvUf === data.crmvUf);
  if (byCrmv) return `Este CRMV já está cadastrado para ${byCrmv.name}.`;
  return null;
}

export async function createTeamMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, MEMBER_FIELDS);
  const parsed = memberSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const password = passwordField.safeParse(formData.get("password"));
  if (!password.success) return { error: password.error.issues[0].message, fields };

  const duplicate = await findDuplicateMember(admin.clinicId, null, parsed.data);
  if (duplicate) return { error: duplicate, fields };

  const { name, email, role, ...profile } = parsed.data;
  try {
    const user = await createUserWithPassword({ name, email, role, password: password.data, clinicId: admin.clinicId });
    await db.user.update({ where: { id: user.id }, data: profile });
    await audit(admin, {
      action: "CRIAR",
      entity: "usuario",
      entityId: user.id,
      summary: `Cadastrou ${name} na equipe (${ROLE_LABELS[role]})`,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível criar o usuário.", fields };
  }
  revalidatePath("/painel/usuarios");
  redirect("/painel/usuarios?criado=1");
}

export async function updateTeamMember(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const fields = formFields(formData, MEMBER_FIELDS);
  const member = await db.user.findFirst({ where: { id: userId, clinicId: admin.clinicId } });
  if (!member) return { error: "Pessoa não encontrada.", fields };
  if (isDemoAccount(member.email)) {
    // Na demonstração, e-mail e perfil das contas de acesso rápido não mudam.
    fields.email = member.email;
    fields.role = member.role;
  }
  // O administrador não muda o próprio perfil (evita a clínica ficar sem admin).
  if (member.id === admin.id) fields.role = member.role;

  const parsed = memberSchema.safeParse(fields);
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const duplicate = await findDuplicateMember(admin.clinicId, member.id, parsed.data);
  if (duplicate) return { error: duplicate, fields };

  await db.user.update({ where: { id: member.id }, data: parsed.data });
  await audit(admin, {
    action: "EDITAR",
    entity: "usuario",
    entityId: member.id,
    summary: `Editou o cadastro de ${parsed.data.name}`,
    changes: diffChanges(member, parsed.data),
  });
  revalidatePath("/painel/usuarios");
  revalidatePath(`/painel/usuarios/${member.id}`);
  return { success: "Cadastro atualizado.", fields };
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
  if (!member || isDemoAccount(member.email)) return;
  await db.user.update({ where: { id: member.id }, data: { role } });
  if (member.role !== role) {
    await audit(admin, {
      action: "EDITAR",
      entity: "usuario",
      entityId: member.id,
      summary: `Mudou o perfil de ${member.name} para ${ROLE_LABELS[role]}`,
      changes: diffChanges(member, { role }),
    });
  }
  revalidatePath("/painel/usuarios");
}

export async function toggleActive(formData: FormData) {
  const admin = await requireClinicUser(["ADMIN_CLINICA"]);
  const userId = z.string().min(1).parse(formData.get("userId"));
  if (userId === admin.id) return;
  const member = await findMember(admin.clinicId, userId);
  if (!member || isDemoAccount(member.email)) return;
  await db.user.update({ where: { id: member.id }, data: { active: !member.active } });
  await audit(admin, {
    action: "STATUS",
    entity: "usuario",
    entityId: member.id,
    summary: member.active ? `Desativou o acesso de ${member.name}` : `Reativou o acesso de ${member.name}`,
    changes: diffChanges(member, { active: !member.active }),
  });
  if (member.active) await revokeUserSessions(member.id);
  revalidatePath("/painel/usuarios");
  revalidatePath(`/painel/usuarios/${member.id}`);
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
  if (isDemoAccount(member.email)) return { error: "As contas da demonstração não podem ter a senha trocada." };

  await setUserPassword(member.id, parsed.data.password);
  await revokeUserSessions(member.id);
  await audit(admin, {
    action: "EDITAR",
    entity: "usuario",
    entityId: member.id,
    summary: `Trocou a senha de ${member.name}`,
    changes: diffChanges({ password: "x" }, { password: "y" }),
  });
  return { success: "Senha alterada." };
}
