"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, diffChanges } from "@/lib/audit";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { requireSystemAdmin } from "@/lib/session";
import { createUserWithPassword, revokeUserSessions } from "@/lib/users";
import { slugify } from "@/lib/utils";

const createSchema = z.object({
  clinicName: z.string().trim().min(2, "Informe o nome da clínica."),
  adminName: z.string().trim().min(2, "Informe o nome do administrador da clínica."),
  adminEmail: z.email("Informe um e-mail válido para o administrador."),
  adminPassword: z.string().min(8, "A senha provisória precisa ter pelo menos 8 caracteres."),
});

/** Cadastra uma clínica nova e o seu primeiro administrador. Só o admin do sistema pode. */
export async function createClinic(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireSystemAdmin();
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  const fields = {
    clinicName: String(formData.get("clinicName") ?? ""),
    adminName: String(formData.get("adminName") ?? ""),
    adminEmail: String(formData.get("adminEmail") ?? ""),
  };
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { clinicName, adminName, adminEmail, adminPassword } = parsed.data;

  const baseSlug = slugify(clinicName) || "clinica";
  const taken = await db.clinic.count({ where: { slug: { startsWith: baseSlug } } });
  const clinic = await db.clinic.create({
    data: { name: clinicName, slug: taken ? `${baseSlug}-${taken + 1}` : baseSlug },
  });

  try {
    await createUserWithPassword({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: "ADMIN_CLINICA",
      clinicId: clinic.id,
    });
  } catch (error) {
    await db.clinic.delete({ where: { id: clinic.id } });
    return { error: error instanceof Error ? error.message : "Não foi possível cadastrar a clínica.", fields };
  }

  await audit(admin, {
    action: "CRIAR",
    entity: "clinica",
    entityId: clinic.id,
    clinicId: clinic.id,
    summary: `Cadastrou a clínica ${clinicName}, com ${adminName} (${adminEmail}) como administrador`,
  });
  revalidatePath("/painel/clinicas");
  return { success: `${clinicName} foi cadastrada. ${adminName} já pode entrar com o e-mail ${adminEmail}.` };
}

/** Suspende ou reativa o acesso de uma clínica inteira. */
export async function toggleClinicActive(formData: FormData) {
  const admin = await requireSystemAdmin();
  const clinicId = z.string().min(1).parse(formData.get("clinicId"));
  const clinic = await db.clinic.findUnique({ where: { id: clinicId } });
  if (!clinic) return;

  await db.clinic.update({ where: { id: clinic.id }, data: { active: !clinic.active } });
  await audit(admin, {
    action: "STATUS",
    entity: "clinica",
    entityId: clinic.id,
    clinicId: clinic.id,
    summary: clinic.active ? `Suspendeu o acesso da clínica ${clinic.name}` : `Reativou a clínica ${clinic.name}`,
    changes: diffChanges(clinic, { active: !clinic.active }),
  });
  if (clinic.active) {
    const users = await db.user.findMany({ where: { clinicId: clinic.id }, select: { id: true } });
    await Promise.all(users.map((user) => revokeUserSessions(user.id)));
  }
  revalidatePath("/painel/clinicas");
}
